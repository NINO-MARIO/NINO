package app.nino

import android.app.ActivityManager
import android.content.Context
import com.avendrasolviera.adtraphone.NativeLlama
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.ByteBuffer
import java.nio.CharBuffer
import java.nio.charset.CodingErrorAction
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean

/** An error whose message is a short code (NOT_INSTALLED, CHECKSUM, ...). The web layer maps it to text. */
class LlmError(val code: String) : Exception(code)

/**
 * On-device chat models, run by the existing llama.cpp binary inside libadtra_inference.so.
 * Each accepted model is catalogued with a pinned release tag, file, size and SHA-256.
 * Downloads are owned by LlmDownloadService; native inference remains serialized by [lock].
 * Generation cancellation is request-scoped and coordinated by the existing generation owner.
 */
class NinoLlm(private val ctx: Context) {
    companion object {
        const val MODEL_ID = "native_sakthai_coder15_q4km"
        /** ค่าเริ่มต้นของแอป: Qwen3-0.6B (เล็กสุดในชุดและโหลดได้บนเครื่องที่ RAM น้อย) */
        const val DEFAULT_MODEL_ID = "native:qwen3-0.6b:q8_0"
        const val TAG = "model-sakthai-coder-1.5b-q4km"
        const val ORIGIN_REVISION = "948ff67096a06702d3ef5e747fc04f506bef6231"
        const val FILE = "qwen2.5-coder-1.5b-instruct-q4_k_m.gguf"
        const val BYTES = 1117320768L
        const val SHA256 = "cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046"
        /** Free space to keep on top of the bytes still to download. */
        const val SPACE_MARGIN = 300_000_000L
        const val ARCH = "qwen2"
        /** ggml file type for Q4_K_M. */
        const val FILE_TYPE = 15
        /** Context budget in tokens passed to generate. */
        const val CTX = 2048
        const val MAX_TOKENS_CAP = 512
        const val TIME_LIMIT_MS = 60000
        /** Larger budget for the classroom (longOut): context, output cap and time limit. */
        const val LONG_CTX = 8192
        const val LONG_MAX_TOKENS_CAP = 1536
        const val LONG_TIME_LIMIT_MS = 240000
        private val UTF8 = StandardCharsets.UTF_8

        /** โมเดลหนึ่งตัวที่แอปรับได้: ไฟล์ Release, ขนาด, sha256 และสถาปัตยกรรม (ตรงกับ tools/model-release.json) */
        data class Spec(
            val id: String, val tag: String, val file: String, val bytes: Long,
            val sha256: String, val arch: String, val fileType: Int,
            val name: String = id, val quant: String = "unknown", val license: String = "Apache-2.0"
        )

        /** Native models are pinned to NINO release assets; the UI reads this one source of truth. */
        val SPECS: Map<String, Spec> = listOf(
            Spec(MODEL_ID, TAG, FILE, BYTES, SHA256, ARCH, FILE_TYPE, "SakThai Coder 1.5B", "Q4_K_M", "Apache-2.0"),
            Spec(
                "native:qwen3-0.6b:q8_0", "model-qwen3-0.6b-q8_0", "Qwen3-0.6B-Q8_0.gguf", 639446688L,
                "9465e63a22add5354d9bb4b99e90117043c7124007664907259bd16d043bb031", "qwen3", 7,
                "Qwen3 0.6B", "Q8_0", "Apache-2.0"
            ),
        ).associateBy { it.id }
    }

    private val lock = Any()
    private val generationOwner = ActiveLlmGeneration()
    @Volatile private var handle = 0L
    private val modelLoadState = NativeModelLoadState()
    @Volatile private var generating = false

    private fun modelFile(spec: Spec = SPECS.getValue(DEFAULT_MODEL_ID)): File = File(File(ctx.filesDir, "llm"), spec.file)

    fun isInstalled(spec: Spec = SPECS.getValue(DEFAULT_MODEL_ID)): Boolean = modelFile(spec).let { it.isFile && it.length() == spec.bytes }

    /** Verify the pinned artifact before treating a size-matched file as ready for inference. */
    fun isVerifiedInstalled(spec: Spec = SPECS.getValue(DEFAULT_MODEL_ID)): Boolean {
        val file = modelFile(spec)
        if (!file.isFile || file.length() != spec.bytes) return false
        return try { hashHex(file) == spec.sha256 } catch (_: Exception) { false }
    }

    private fun specOf(id: String): Spec = SPECS[id] ?: throw LlmError("UNKNOWN_MODEL")

    /** Whether the bundled library loads on this device. */
    fun libraryOk(): Boolean = try {
        NativeLlama.compatibleCpu()
        true
    } catch (e: Throwable) {
        false
    }

    fun status(): JSONObject {
        val modelDir = File(ctx.filesDir, "llm")
        val models = JSONArray(SPECS.values.map { spec ->
            JSONObject()
                .put("id", spec.id)
                .put("name", spec.name)
                .put("installed", isInstalled(spec))
                .put("loaded", modelLoadState.isLoadedFor(spec.id))
                .put("bytes", spec.bytes)
                .put("estimatedRamBytes", (spec.bytes.toDouble() * 1.5 + 448.0 * 1024.0 * 1024.0).toLong())
                .put("quant", spec.quant)
                .put("license", spec.license)
                .put("arch", spec.arch)
        })
        val download = LlmDownloadService.snapshot(ctx)
        val defaultSpec = SPECS.getValue(DEFAULT_MODEL_ID)
        val used = modelDir.listFiles()?.filter { it.isFile }?.sumOf { it.length() } ?: 0L
        return JSONObject()
            .put("model", DEFAULT_MODEL_ID)
            .put("installed", isInstalled(defaultSpec))
            .put("loaded", modelLoadState.loaded)
            .put("loadedModel", modelLoadState.loadedId)
            .put("bytes", defaultSpec.bytes)
            .put("models", models)
            .put("storageUsed", used)
            .put("storageFree", modelDir.parentFile?.usableSpace ?: ctx.filesDir.usableSpace)
            .put("download", download)
            .put("libraryOk", libraryOk())
    }

    /**
     * Only the release asset of this repo's TAG may be fetched. GitHub answers that URL with a redirect to its
     * storage host, which is the only other host accepted.
     */
    private fun allowedUrl(url: URL): Boolean {
        if (url.protocol != "https") return false
        val host = url.host
        if (host == "objects.githubusercontent.com" || host == "release-assets.githubusercontent.com") return true
        return host == "github.com" && SPECS.values.any { url.path == "/NINO-MARIO/NINO/releases/download/${it.tag}/${it.file}" }
    }

    /**
     * Opens the URL and follows redirects by hand, so that every host along the way is checked.
     * from > 0 asks for the rest of the file (Range); the caller checks whether the server answered 206.
     */
    private fun openFollowing(start: URL, from: Long = 0L): HttpURLConnection {
        var url = start
        for (hop in 0 until 6) {
            if (!allowedUrl(url)) throw LlmError("DOWNLOAD_HOST")
            val c = url.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 20000
            c.readTimeout = 60000
            c.setRequestProperty("User-Agent", "NINO")
            if (from > 0) c.setRequestProperty("Range", "bytes=$from-")
            val code = c.responseCode
            if (code == 301 || code == 302 || code == 303 || code == 307 || code == 308) {
                val loc = c.getHeaderField("Location") ?: throw LlmError("DOWNLOAD_HTTP")
                c.disconnect()
                url = URL(url, loc)
                continue
            }
            if (code != 200 && code != 206) {
                c.disconnect()
                throw LlmError("DOWNLOAD_HTTP")
            }
            return c
        }
        throw LlmError("DOWNLOAD_HTTP")
    }

    /** Reads a file into the digest (used when a download resumes from a partial file). */
    private fun hashInto(file: File, digest: MessageDigest) {
        file.inputStream().use { input ->
            val buf = ByteArray(256 * 1024)
            while (true) {
                val n = input.read(buf)
                if (n < 0) break
                digest.update(buf, 0, n)
            }
        }
    }

    private fun hashHex(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        hashInto(file, digest)
        return digest.digest().joinToString("") { String.format("%02x", it.toInt() and 0xff) }
    }

    /**
     * Downloads the pinned file to a .part file, checks size and sha256, then moves it into place.
     * The .part file is kept when the connection drops or the user cancels, so the next call resumes it with a
     * Range request instead of starting over. It is deleted only when the checksum fails.
     */
    @Synchronized
    fun download(model: String, cancel: AtomicBoolean, onProgress: (Int) -> Unit) {
        val spec = specOf(model)
        val target = modelFile(spec)
        if (isInstalled(spec)) {
            val existingHash = hashHex(target)
            if (existingHash == spec.sha256) {
                onProgress(100)
                return
            }
            // Never trust a file just because its byte length matches the catalog.
            target.delete()
        }
        val dir = target.parentFile ?: throw LlmError("STORAGE")
        dir.mkdirs()
        val part = File(dir, "${spec.file}.part")
        if (part.length() > spec.bytes) part.delete()

        // Production APKs may carry the pinned default model in assets/models.
        // Materialize it into app-private storage on first use because llama.cpp
        // consumes a filesystem path, not an AssetManager stream. Keep the same
        // size + SHA-256 gate as downloaded models and never trust packaged bytes blindly.
        val bundledNames = try { ctx.assets.list("models")?.toSet().orEmpty() } catch (_: Exception) { emptySet() }
        if (spec.file in bundledNames) {
            if (dir.usableSpace < spec.bytes + SPACE_MARGIN) throw LlmError("STORAGE_LOW")
            part.delete()
            val digest = MessageDigest.getInstance("SHA-256")
            var copied = 0L
            ctx.assets.open("models/${spec.file}").use { input ->
                FileOutputStream(part).use { output ->
                    val buffer = ByteArray(256 * 1024)
                    var last = -1
                    while (true) {
                        if (cancel.get()) {
                            part.delete()
                            throw LlmError("CANCELLED")
                        }
                        val n = input.read(buffer)
                        if (n < 0) break
                        copied += n
                        if (copied > spec.bytes) {
                            part.delete()
                            throw LlmError("CHECKSUM")
                        }
                        output.write(buffer, 0, n)
                        digest.update(buffer, 0, n)
                        val pct = (copied * 100 / spec.bytes).toInt().coerceAtMost(99)
                        if (pct != last) {
                            last = pct
                            onProgress(pct)
                        }
                    }
                }
            }
            val bundledHash = digest.digest().joinToString("") { String.format("%02x", it.toInt() and 0xff) }
            if (copied != spec.bytes || bundledHash != spec.sha256) {
                part.delete()
                throw LlmError("CHECKSUM")
            }
            if (!part.renameTo(target)) {
                part.delete()
                throw LlmError("STORAGE")
            }
            onProgress(100)
            return
        }
        var have = part.length()
        // ต้องมีที่ว่างพอสำหรับส่วนที่เหลือ และเผื่อไว้อีกนิดให้ระบบไฟล์
        if (have < spec.bytes && dir.usableSpace < (spec.bytes - have) + SPACE_MARGIN) throw LlmError("STORAGE_LOW")
        val digest = MessageDigest.getInstance("SHA-256")
        var got = have
        if (have < spec.bytes) {
            val conn = openFollowing(URL("https://github.com/NINO-MARIO/NINO/releases/download/${spec.tag}/${spec.file}"), have)
            try {
                val resumed = have > 0 && conn.responseCode == 206
                if (resumed) {
                    hashInto(part, digest)
                } else {
                    // เซิร์ฟเวอร์ไม่รับช่วงต่อ จึงเริ่มใหม่ทั้งไฟล์
                    have = 0L
                    got = 0L
                }
                conn.inputStream.use { input ->
                    FileOutputStream(part, resumed).use { out ->
                        val buf = ByteArray(64 * 1024)
                        var last = -1
                        while (true) {
                            if (cancel.get()) throw LlmError("CANCELLED")
                            val n = input.read(buf)
                            if (n < 0) break
                            out.write(buf, 0, n)
                            digest.update(buf, 0, n)
                            got += n
                            val pct = (got * 100 / spec.bytes).toInt().coerceAtMost(99)
                            if (pct != last) {
                                last = pct
                                onProgress(pct)
                            }
                        }
                    }
                }
            } finally {
                conn.disconnect()
            }
        } else {
            // ไฟล์เต็มแล้วแต่ยังไม่ได้ตรวจ (แอปปิดก่อนย้ายไฟล์)
            hashInto(part, digest)
        }
        val hex = digest.digest().joinToString("") { String.format("%02x", it.toInt() and 0xff) }
        if (got != spec.bytes || hex != spec.sha256) {
            part.delete()
            throw LlmError("CHECKSUM")
        }
        if (!part.renameTo(target)) {
            part.delete()
            throw LlmError("STORAGE")
        }
        onProgress(100)
    }

    /** Loads the installed file into a native handle. */
    /**
     * Loads one installed model. Returns true when the phone's free RAM looks too small for it.
     * The web side refuses such loads itself while its memory guard is on; with the guard off,
     * this only reports the warning and still loads (same budget formula as memory-guard.js).
     */
    fun load(model: String, guard: Boolean = true): Boolean {
        val spec = specOf(model)
        if (!isInstalled(spec)) throw LlmError("NOT_INSTALLED")
        // Validate the pinned artifact before passing any path to JNI.
        if (hashHex(modelFile(spec)) != spec.sha256) {
            modelFile(spec).delete()
            throw LlmError("CHECKSUM")
        }
        val low = !guard && lowMemory(spec)
        synchronized(lock) {
            if (handle == 0L) handle = NativeLlama.create()

            // Fail closed before touching JNI: if unload/reset/load throws, status must not
            // continue advertising the previous model as ready.
            val hadNativeModel = modelLoadState.nativeMayBeLoaded
            modelLoadState.beginLoad()
            if (hadNativeModel) {
                NativeLlama.unload(handle)
                modelLoadState.markNativeUnloadSucceeded()
            }
            NativeLlama.reset(handle)
            // A failed JNI load may have partially populated the handle. Remember that so
            // the next attempt unloads it before trying again.
            modelLoadState.markNativeLoadAttempted()
            NativeLlama.load(
                handle,
                modelFile(spec).absolutePath.toByteArray(UTF8),
                spec.arch.toByteArray(UTF8),
                spec.fileType,
                true
            )
            modelLoadState.markLoaded(model)
        }
        return low
    }

    private fun lowMemory(spec: Spec): Boolean {
        val am = ctx.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return false
        val mi = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mi)
        val needMb = spec.bytes / (1024.0 * 1024.0) * 1.5 + 448.0
        val availMb = mi.availMem / (1024.0 * 1024.0)
        return needMb > availMb
    }

    /**
     * Runs one chat turn. messages is [{role, content}, ...]. onChunk gets text as it is produced.
     * Returns { stats: [...] } from the library.
     */
    fun chat(
        requestId: String,
        model: String,
        messages: JSONArray,
        maxTokens: Int,
        temperature: Double,
        longOut: Boolean,
        cancel: AtomicBoolean,
        onChunk: (String) -> Unit
    ): JSONObject {
        specOf(model)
        if (messages.length() == 0) throw LlmError("INVALID_INPUT")
        synchronized(lock) {
            if (cancel.get()) throw LlmError("CANCELLED")
            if (!modelLoadState.isLoadedFor(model) || handle == 0L) throw LlmError("NOT_LOADED")
            val n = messages.length()
            val roles = Array(n) { messages.getJSONObject(it).optString("role", "user").toByteArray(UTF8) }
            val contents = Array(n) { messages.getJSONObject(it).optString("content", "").toByteArray(UTF8) }
            val threads = Runtime.getRuntime().availableProcessors().coerceIn(2, 4)
            val stream = Utf8Stream(onChunk)
            val sink = NativeLlama.Sink { b -> if (!cancel.get()) stream.push(b) }
            if (!generationOwner.begin(requestId, cancel) {
                // The packaged JNI cancel flag remains set until reset(handle).
                // Reset inside the ownership gate so cancel() cannot race between
                // clearing the native flag and publishing this request as active.
                NativeLlama.reset(handle)
            }) throw LlmError("CANCELLED")
            generating = true
            val stats = try {
                NativeLlama.generate(
                    handle, roles, contents,
                    if (longOut) LONG_CTX else CTX, threads,
                    maxTokens.coerceIn(1, if (longOut) LONG_MAX_TOKENS_CAP else MAX_TOKENS_CAP),
                    if (longOut) LONG_TIME_LIMIT_MS else TIME_LIMIT_MS,
                    temperature.toFloat().coerceIn(0f, 1.5f), ByteArray(0), sink
                )
            } finally {
                generating = false
                generationOwner.finish(requestId)
            }
            stream.finish()
            if (cancel.get()) throw LlmError("CANCELLED")
            return JSONObject().put("stats", JSONArray(stats.toList()))
        }
    }

    /** Cancels only the generation owned by requestId; safe for queued and unrelated bridge operations. */
    fun cancelGeneration(requestId: String, cancel: AtomicBoolean) {
        generationOwner.cancel(requestId, cancel) {
            val h = handle
            if (h != 0L) NativeLlama.cancel(h)
        }
    }

    /** Remove only a catalogued model from the app-private model directory. */
    @Synchronized
    fun delete(model: String): Boolean {
        val spec = specOf(model)
        val transfer = LlmDownloadService.snapshot(ctx)
        if (transfer.optString("model") == model && transfer.optString("state") in setOf("queued", "downloading")) {
            throw LlmError("BUSY")
        }
        if (modelLoadState.isLoadedFor(model)) unload()
        val target = modelFile(spec)
        val part = File(target.parentFile, "${spec.file}.part")
        val removedTarget = !target.exists() || target.delete()
        val removedPart = !part.exists() || part.delete()
        if (!removedTarget || !removedPart) throw LlmError("STORAGE")
        return removedTarget || removedPart
    }

    fun unload() {
        synchronized(lock) {
            // Clear the public ready state even if JNI unload fails; retain the native
            // may-be-loaded marker so a later retry can attempt cleanup again.
            modelLoadState.markUnloaded()
            if (modelLoadState.nativeMayBeLoaded && handle != 0L) {
                NativeLlama.unload(handle)
                modelLoadState.markNativeUnloadSucceeded()
            }
        }
    }

    /**
     * Decodes streamed bytes into text. A character split across two callbacks is kept until the rest arrives.
     */
    private class Utf8Stream(private val emit: (String) -> Unit) {
        private val dec = StandardCharsets.UTF_8.newDecoder()
            .onMalformedInput(CodingErrorAction.REPLACE)
            .onUnmappableCharacter(CodingErrorAction.REPLACE)
        private var rest = ByteArray(0)

        fun push(b: ByteArray) = run(rest + b, false)

        fun finish() {
            run(rest, true)
            rest = ByteArray(0)
        }

        private fun run(bytes: ByteArray, end: Boolean) {
            val inBuf = ByteBuffer.wrap(bytes)
            val out = CharBuffer.allocate(bytes.size + 4)
            dec.decode(inBuf, out, end)
            if (end) dec.flush(out)
            out.flip()
            if (out.hasRemaining()) emit(out.toString())
            rest = ByteArray(inBuf.remaining()).also { inBuf.get(it) }
        }
    }
}
