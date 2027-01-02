package app.nino

import android.app.Activity
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import app.nino.core.BundleStore
import app.nino.core.Fetcher
import app.nino.core.HostPolicy
import app.nino.core.MiniJson
import app.nino.core.OtaCore
import app.nino.core.RingLog
import app.nino.core.SimGate
import app.nino.core.Shell
import app.nino.core.Trust
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.CountDownLatch
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

/** What the bridge needs from the activity. Kept as an interface so the bridge never holds a WebView itself. */
interface BridgeHost {
    val activity: Activity
    fun reloadWeb()
    fun restartApp()
    fun snapshot(label: String, done: (JSONObject) -> Unit)
    fun markHealthy()
    fun openInstallSettings()

    /** Hides the system bars while the game is open (true) and gives them back exactly as they were (false). */
    fun setImmersive(on: Boolean)
    fun setKeepAlive(on: Boolean)

    /** Opens the system audio picker. Calls done(uri) with the picked file, or done(null) when cancelled. */
    fun pickAudio(done: (Uri?) -> Unit)

    /** Asks for the notification permission (Android 13+) so the playback controls can show. */
    fun askNotifications()

    /** Lets the user pick where to save [bytes] (system file picker). Calls done(true, "") or done(false, reason). */
    fun saveFile(name: String, mime: String, bytes: ByteArray, done: (Boolean, String) -> Unit)
}

private class BridgeError(msg: String, val code: String) : Exception(msg)

class NativeBridge(
    private val host: BridgeHost,
    private val vault: Vault,
    private val consent: Consent,
    private val apk: ApkUpdater,
    private val snaps: Snap,
    private val audio: LocalAudio
) : WebViewCompat.WebMessageListener {

    companion object {
        /**
         * Bump when a native operation is added (tools/check.js requires js/native-bridge.js to match this number).
         * 3 = "immersive" op. The web layer does NOT require it (version.js NINO_BRIDGE_API stays 2): old APKs must keep
         * getting OTA web bundles, so the web layer feature-detects the op instead.
         * 4 = "saveFile" op (system file picker). Same rule: the web layer feature-detects bridge >= 4.
         * 5 = "llm.*" ops (on-device chat model, see NinoLlm.kt). Same rule: the web layer feature-detects bridge >= 5.
         * 6 = "keepAlive" op (foreground playback service so music keeps playing in the background). Same rule: feature-detect >= 6.
         * 7 = "audio.*" ops (local audio files played by PlaybackService, which keeps playing after the home key).
         *     keepAlive is now a no-op. Same rule: feature-detect >= 7.
         * 10 = foreground model downloads and catalogued model removal.
         * 11 = host-issued, one-time tool authorization grants bound to tool name, request ID, and canonical arguments.
         */
        // 8 = http ตั้ง authHeader ได้ เนทีฟเติมคีย์จากตู้นิรภัยเอง คีย์ไม่ต้องไปถึง JS
        const val BRIDGE_API = 11
        /** header ที่เนทีฟเติมค่าจากตู้นิรภัยได้ (นอกรายการนี้ไม่รับ) */
        val AUTH_HEADERS = setOf("x-goog-api-key")
        internal fun allowsVaultTarget(name: String, url: URL, authHeader: String, authQuery: String): Boolean {
            val secureOrigin = url.protocol.equals("https", true) &&
                (url.port == -1 || url.port == 443) &&
                url.userInfo == null
            return when (name) {
                "github_token" -> secureOrigin &&
                    url.host.equals("api.github.com", true) &&
                    authHeader.isEmpty() &&
                    authQuery.isEmpty()
                "gemini_key" -> secureOrigin &&
                    url.host.equals("generativelanguage.googleapis.com", true) &&
                    authHeader.equals("x-goog-api-key", true) &&
                    authQuery.isEmpty()
                "ninearm_key" -> secureOrigin &&
                    url.host.equals("gateway.9arm.co", true) &&
                    authHeader.isEmpty() &&
                    authQuery.isEmpty()
                "openai_key" -> secureOrigin &&
                    url.host.equals("api.openai.com", true) &&
                    url.path.startsWith("/v1/") &&
                    url.query == null &&
                    url.ref == null &&
                    authHeader.isEmpty() &&
                    authQuery.isEmpty()
                // Unknown/future vault entries are denied until an explicit host policy is added.
                else -> false
            }
        }
        // Keep these labels aligned with the provider credential allowlist and NativeVaultPolicyTest; missing keys must never fall back to an unauthenticated request.
        /** Never echo transport exception text when a request used a secret from the native vault.
         * URLConnection exceptions may include the full request URL (including percent-encoded query credentials)
         * or implementation-specific request details. A fixed message avoids leaking either auth channel.
         */
        internal fun safeHttpErrorMessage(message: String?, vaultAuthUsed: Boolean): String =
            if (vaultAuthUsed) "คำขอที่ใช้ข้อมูลรับรองจากตู้นิรภัยล้มเหลว"
            else message ?: "เกิดข้อผิดพลาดในการเชื่อมต่อ"

        internal fun shouldForwardHttpBody(statusCode: Int, vaultAuthUsed: Boolean): Boolean =
            !(vaultAuthUsed && statusCode !in 200..299)
        internal fun vaultCredentialLabel(name: String): String? = when (name) {
            "github_token" -> "GitHub Token"
            "gemini_key" -> "Gemini API key"
            "ninearm_key" -> "9arm API key"
            "openai_key" -> "OpenAI API key"
            else -> null
        }
        /** Largest base64 payload accepted by saveFile (about 16 MB of file data). */
        const val SAVE_MAX_B64 = 24 * 1024 * 1024
    }

    private val ctx: Context get() = host.activity
    private val app: NinoApp get() = NinoApp.instance
    private val llm: NinoLlm get() = app.llm
    // Bound background work so bursts cannot create unbounded threads or queued payloads.
    private val pool = ThreadPoolExecutor(
        2, 4, 30L, TimeUnit.SECONDS, ArrayBlockingQueue(64),
        { task -> Thread(task, "NINO-Bridge").apply { isDaemon = true } },
        ThreadPoolExecutor.AbortPolicy()
    )
    private val ui = Handler(Looper.getMainLooper())
    private val jobs = ConcurrentHashMap<String, HttpURLConnection>()
    // Keep LLM-owned requests separate so disposing an idle bridge never initializes the model.
    private val llmCancels = BridgeLlmCancellationRegistry()
    private val requestRegistry = BridgeRequestRegistry()
    private val toolAuthorization = ToolAuthorization()
    private val toolConsentLock = Any()
    private val disposed = AtomicBoolean(false)

    @Volatile
    private var termGranted = false

    @Volatile
    private var execAlways = false

    /** Stop work owned by this bridge before its WebView is destroyed or replaced. */
    fun dispose() {
        if (!disposed.compareAndSet(false, true)) return
        requestRegistry.cancelAll()
        toolAuthorization.clear()
        RustHttpTransport.cancelAll()
        jobs.values.forEach { connection -> try { connection.disconnect() } catch (_: Exception) {} }
        jobs.clear()
        llmCancels.snapshot().forEach { (id, flag) ->
            try { llm.cancelGeneration(id, flag) } catch (_: Throwable) {}
        }
        llmCancels.clear()
        pool.shutdownNow()
    }

    private var logWindowStart = 0L
    private var logWindowCount = 0

    override fun onPostMessage(
        view: WebView,
        message: WebMessageCompat,
        sourceOrigin: Uri,
        isMainFrame: Boolean,
        replyProxy: JavaScriptReplyProxy
    ) {
        if (disposed.get()) return
        if (!isMainFrame || sourceOrigin.toString() != MainActivity.ORIGIN) return
        val raw = message.data ?: return
        val m = try { JSONObject(raw) } catch (e: Exception) { return }
        val id = m.optString("id")
        if (!BridgeRequestRegistry.isValidId(id)) {
            app.log.incr("bridge.invalid_request_id")
            return
        }
        val requestOwner = Any()
        val requestCancellation = AtomicBoolean(false)
        if (!requestRegistry.reserve(id, requestOwner, requestCancellation)) {
            // A duplicate ID cannot be replied to safely: the original JS callback
            // is keyed by that same ID and would consume the duplicate's error.
            app.log.incr("bridge.duplicate_request_id")
            return
        }
        val send: (JSONObject) -> Unit = { o ->
            o.put("id", id)
            val terminal = o.optBoolean("done") || o.has("error")
            val streamedChunk = o.has("chunk")
            val delivered = if (streamedChunk) CountDownLatch(1) else null
            val s = o.toString()
            val queued = ui.post {
                try {
                    if (!disposed.get()) {
                        try { replyProxy.postMessage(s) } catch (_: Exception) {}
                    }
                } finally {
                    delivered?.countDown()
                    if (terminal) requestRegistry.release(id, requestOwner)
                }
            }
            if (!queued) {
                delivered?.countDown()
                if (streamedChunk) {
                    requestCancellation.set(true)
                    RustHttpTransport.cancel(id)
                }
                if (terminal) requestRegistry.release(id, requestOwner)
            } else if (delivered != null) {
                try {
                    if (!delivered.await(15, TimeUnit.SECONDS)) {
                        requestCancellation.set(true)
                        RustHttpTransport.cancel(id)
                    }
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                    requestCancellation.set(true)
                    RustHttpTransport.cancel(id)
                }
            }
        }
        try {
            dispatch(m.optString("op"), m, id, send)
        } catch (e: Exception) {
            app.log.log(RingLog.E, "bridge", "op ${m.optString("op")} crashed: ${e.javaClass.simpleName}: ${e.message}")
            send(JSONObject().put("error", e.message ?: e.javaClass.simpleName))
        }
    }

    private fun done(): JSONObject = JSONObject().put("done", true)

    private fun dispatch(op: String, m: JSONObject, id: String, send: (JSONObject) -> Unit) {
        // Flux-Sim (BuildConfig.SIM): ไม่เช็กและไม่ติดตั้ง OTA เพื่อให้ผลทดสอบทำซ้ำได้ ยกเว้น ota.state อ่านอย่างเดียว
        if (SimGate.blocksOta(BuildConfig.SIM, op)) {
            send(JSONObject().put("error", "OTA ปิดอยู่ในเครื่องทดสอบ").put("code", "ota-disabled-sim"))
            return
        }
        when (op) {
            "info" -> send(done().put("info", info()))
            "tool.authorize" -> async(send, op) {
                val toolName = m.optString("toolName")
                val requestId = m.optString("requestId")
                val argsObject = if (m.has("args")) m.opt("args") as? JSONObject
                    ?: throw BridgeError("อาร์กิวเมนต์เครื่องมือต้องเป็น JSON object", "tool_args_invalid")
                else JSONObject()
                val args = plainJson(argsObject)
                val policy = toolAuthorization.policy(toolName)
                    ?: throw BridgeError("เครื่องมือนี้ยังไม่มีนโยบายอนุญาต", "tool_unknown")
                if (policy.blocked) throw BridgeError("เครื่องมือนี้ถูกปิดกั้นโดยนโยบายของ NINO", "tool_blocked")
                if (policy.approvalRequired) {
                    val body = listOf(
                        "เครื่องมือ: $toolName",
                        "ระดับความเสี่ยง: ${policy.riskTier} · ${policy.category}",
                        policy.description,
                        toolAuthorization.scopeSummary(args),
                        "เข้าถึงเครือข่าย: ${if (policy.networkAccess) "ใช่" else "ไม่"}",
                        "เปลี่ยนแปลงข้อมูลหรือสถานะ: ${if (policy.mutatesState) "ใช่" else "ไม่"}",
                        "สิทธิ์นี้ใช้ได้ครั้งเดียวและหมดอายุภายใน 30 วินาที"
                    ).joinToString("\n")
                    val decision = synchronized(toolConsentLock) {
                        consent.ask("อนุญาตให้ NINO ใช้เครื่องมือนี้?", body, false)
                    }
                    if (decision != Consent.ONCE) {
                        app.log.log(RingLog.W, "tool-gate", "denied $toolName request=$requestId")
                        throw BridgeError("ผู้ใช้ปฏิเสธการใช้เครื่องมือ", "tool_denied")
                    }
                }
                val grant = try {
                    toolAuthorization.issue(toolName, requestId, args)
                } catch (e: Exception) {
                    throw BridgeError("คำขอสิทธิ์เครื่องมือไม่ถูกต้อง", "tool_request_invalid")
                }
                app.log.log(RingLog.I, "tool-gate", "issued $toolName tier=${policy.riskTier} request=$requestId digest=${grant.argsDigest.take(12)} expires=${grant.expiresAt}")
                JSONObject()
                    .put("token", grant.token)
                    .put("riskTier", policy.riskTier)
                    .put("category", policy.category)
                    .put("approvalRequired", policy.approvalRequired)
                    .put("mutatesState", policy.mutatesState)
                    .put("networkAccess", policy.networkAccess)
                    .put("expiresAt", grant.expiresAt)
            }
            "tool.consume" -> async(send, op) {
                val toolName = m.optString("toolName")
                val requestId = m.optString("requestId")
                val token = m.optString("token")
                val argsObject = if (m.has("args")) m.opt("args") as? JSONObject
                    ?: throw BridgeError("อาร์กิวเมนต์เครื่องมือต้องเป็น JSON object", "tool_args_invalid")
                else JSONObject()
                val args = plainJson(argsObject)
                val consumed = toolAuthorization.consume(token, toolName, requestId, args)
                if (!consumed) throw BridgeError("สิทธิ์เครื่องมือหมดอายุ ถูกใช้ไปแล้ว หรือไม่ตรงกับคำสั่ง", "tool_grant_invalid")
                app.log.log(RingLog.I, "tool-gate", "consumed $toolName request=$requestId")
                JSONObject().put("authorized", true)
            }
            "tool.revoke" -> send(done().put("revoked", toolAuthorization.revoke(m.optString("token"))))
            "vault.has" -> send(done().put("has", vault.has(m.optString("name"))))
            "vault.set" -> {
                vault.set(m.optString("name"), m.optString("value"))
                send(done())
            }
            "vault.del" -> {
                vault.delete(m.optString("name"))
                send(done())
            }
            "http" -> asyncCancelable(send, id, op) { flag -> http(m, id, send, flag) }
            "cancel" -> {
                val t = m.optString("target")
                requestRegistry.cancel(t)
                jobs.remove(t)?.disconnect()
                RustHttpTransport.cancel(t)
                llmCancels.cancel(t) { requestId, flag -> llm.cancelGeneration(requestId, flag) }
                send(done())
            }

            // ---- on-device chat model (bridge 5) ----
            "llm.status" -> send(done().put("llm", llm.status()))
            "llm.download" -> llmOp(send, id, op) { flag ->
                val model = m.optString("model")
                LlmDownloadService.await(host.activity, model, flag) { p ->
                    send(JSONObject().put("progress", p))
                }
                val spec = NinoLlm.SPECS[model] ?: throw LlmError("UNKNOWN_MODEL")
                JSONObject().put("installed", llm.isVerifiedInstalled(spec))
            }
            "llm.download.cancel" -> {
                LlmDownloadService.cancel(host.activity)
                send(done().put("cancelled", true))
            }
            "llm.delete" -> llmOp(send, id, op) {
                JSONObject().put("deleted", llm.delete(m.optString("model")))
            }
            "llm.load" -> llmOp(send, id, op) {
                val low = llm.load(m.optString("model"), m.optBoolean("guard", true))
                JSONObject().put("loaded", true).apply { if (low) put("warning", "LOW_MEMORY") }
            }
            "llm.chat" -> llmOp(send, id, op) { flag ->
                val msgs = m.optJSONArray("messages") ?: JSONArray()
                llm.chat(
                    id, m.optString("model"), msgs, m.optInt("maxTokens", 256),
                    m.optDouble("temperature", 0.7), m.optBoolean("longOut", false), flag
                ) { chunk -> send(JSONObject().put("chunk", chunk)) }
            }
            "llm.unload" -> llmOp(send, id, op) {
                llm.unload()
                JSONObject().put("unloaded", true)
            }

            // ---- OTA: web bundles ----
            "ota.state" -> send(done().put("state", stateJson()))
            "ota.latest" -> async(send, op) {
                val p = core(m).latestPointer()
                JSONObject().put("pointer", if (p == null) JSONObject.NULL else jv(p))
            }
            "ota.probe" -> async(send, op) {
                val i = core(m).fetchInfo(m.optString("tag"))
                JSONObject().put("info", if (i == null) JSONObject.NULL else jv(i.toMap()))
            }
            "ota.remote" -> async(send, op) { JSONObject().put("releases", jv(core(m).remote())) }
            "ota.install" -> asyncCancelable(send, id, op) { flag ->
                val meta = core(m).install(
                    m.optString("tag"),
                    m.optBoolean("allowOlder", false),
                    OtaCore.Events { phase, d, t ->
                        send(JSONObject().put("progress", JSONObject().put("phase", phase).put("done", d).put("total", t)))
                    },
                    flag
                )
                app.log.incr("ota.installs")
                app.log.log(RingLog.I, "ota", "installed ${meta.id} v${meta.version} signed=${meta.signed}")
                if (m.optBoolean("activate", false)) {
                    app.store.activate(meta.id)
                    app.log.log(RingLog.I, "ota", "activated ${meta.id}")
                }
                JSONObject().put("meta", metaJson(meta)).put("state", stateJson())
            }
            "ota.activate" -> async(send, op) {
                app.store.activate(m.optString("bundle"))
                app.log.log(RingLog.I, "ota", "activated ${m.optString("bundle")}")
                JSONObject().put("state", stateJson())
            }
            "ota.step" -> async(send, op) {
                val dir = if (m.optInt("dir", -1) >= 0) 1 else -1
                val t = app.store.stepTarget(dir) ?: throw BridgeError("ไม่มีเวอร์ชันในทิศทางนั้นแล้ว", "end")
                app.store.activate(t)
                app.log.log(RingLog.I, "ota", "stepped ${if (dir < 0) "back" else "next"} to $t")
                JSONObject().put("active", t).put("state", stateJson())
            }
            "ota.remove" -> async(send, op) {
                app.store.remove(m.optString("bundle"))
                JSONObject().put("state", stateJson())
            }
            "ota.pin" -> async(send, op) {
                app.store.pin(m.optString("bundle"), m.optBoolean("pinned", true))
                JSONObject().put("state", stateJson())
            }
            "ota.healthy" -> {
                val target = m.optString("bundle").ifEmpty { app.store.active() }
                try { app.store.markHealthy(target) } catch (e: IOException) {
                    app.log.log(RingLog.E, "ota", "cannot persist health: ${e.message}")
                }
                host.markHealthy()
                send(done().put("state", stateJson()))
            }
            "ota.fail" -> async(send, op) {
                val t = app.store.fail(m.optString("reason", "page reported failure"))
                if (t != null) {
                    app.log.incr("ota.rollbacks")
                    app.log.log(RingLog.W, "ota", "rolled back to $t: ${m.optString("reason")}")
                }
                JSONObject().put("rolledBackTo", t ?: JSONObject.NULL).put("state", stateJson())
            }
            "app.reload" -> {
                send(done())
                ui.postDelayed({ host.reloadWeb() }, 150)
            }
            "app.restart" -> {
                send(done())
                ui.postDelayed({ host.restartApp() }, 150)
            }
            "immersive" -> {
                host.setImmersive(m.optBoolean("on", false))
                send(done())
            }

            // ---- keep music playing in the background (bridge 6) ----
            "keepAlive" -> {
                host.setKeepAlive(m.optBoolean("on", false))
                send(done())
            }

            // ---- local audio that keeps playing in the background (bridge 7) ----
            "audio.add" -> host.pickAudio { uri ->
                if (uri == null) {
                    send(JSONObject().put("error", "ยกเลิกการเลือกไฟล์").put("code", "cancelled"))
                } else {
                    pool.execute {
                        try {
                            send(done().put("item", audio.add(uri)))
                        } catch (e: IllegalArgumentException) {
                            send(JSONObject().put("error", e.message ?: "ไฟล์ไม่ถูกต้อง").put("code", "too-big"))
                        } catch (e: Exception) {
                            send(JSONObject().put("error", "คัดลอกไฟล์ไม่สำเร็จ").put("code", "copy-failed"))
                        }
                    }
                }
            }
            "audio.list" -> send(done().put("items", audio.list()))
            "audio.play" -> {
                host.askNotifications()
                audio.play(m.optString("id")) { err ->
                    send(if (err == null) done() else JSONObject().put("error", err).put("code", "play-failed"))
                }
            }
            "audio.ctl" -> audio.control(m.optString("act"), m.optDouble("sec", 0.0)) { st ->
                send(if (st == null) JSONObject().put("error", "เล่นไม่ได้ ลองอีกครั้ง").put("code", "unreachable") else done().put("state", st))
            }
            "audio.state" -> audio.snapshot { st -> send(done().put("state", st)) }

            // ---- save a file through the system file picker (bridge 4) ----
            "saveFile" -> {
                val b64 = m.optString("data")
                if (b64.isEmpty() || b64.length > SAVE_MAX_B64) {
                    send(JSONObject().put("error", "ไฟล์ใหญ่เกินไปหรือว่างเปล่า").put("code", "too-big"))
                    return
                }
                val bytes = try {
                    android.util.Base64.decode(b64, android.util.Base64.DEFAULT)
                } catch (e: IllegalArgumentException) {
                    send(JSONObject().put("error", "ข้อมูลไม่ถูกต้อง").put("code", "bad-data"))
                    return
                }
                host.saveFile(m.optString("name", "NINO-file"), m.optString("mime", "application/octet-stream"), bytes) { ok, why ->
                    if (ok) send(done().put("saved", true))
                    else send(JSONObject().put("error", why).put("code", "not-saved"))
                }
            }

            // ---- OTA: native APK ----
            "apk.check" -> async(send, op) {
                val info = core(m).apkInfo()
                val installed = AppTrust.installedVersionCode(ctx)
                val o = JSONObject().put("installedCode", installed).put("installedName", app.versionName())
                if (info == null) {
                    o.put("apk", JSONObject.NULL)
                } else {
                    o.put("apk", jv(info)).put("newer", MiniJson.num(info, "versionCode", 0) > installed)
                }
                o
            }
            "apk.install" -> asyncCancelable(send, id, op) { flag ->
                if (!ctx.packageManager.canRequestPackageInstalls()) {
                    host.openInstallSettings()
                    throw BridgeError("ต้องเปิดสิทธิ์ 'ติดตั้งแอปที่ไม่รู้จัก' ให้ NINO ก่อน แล้วกดอีกครั้ง", "need_permission")
                }
                val c = core(m)
                val info = c.apkInfo() ?: throw BridgeError("ยังไม่มี APK ในรีลีส nino-latest", "none")
                val code = MiniJson.num(info, "versionCode", 0)
                if (code <= AppTrust.installedVersionCode(ctx) && !m.optBoolean("force", false)) {
                    throw BridgeError("แอปเป็นเวอร์ชันล่าสุดแล้ว", "uptodate")
                }
                val file = c.downloadApk(info, OtaCore.Events { phase, d, t ->
                    send(JSONObject().put("progress", JSONObject().put("phase", phase).put("done", d).put("total", t)))
                }, flag)
                val mine = AppTrust.certDer(ctx)
                val theirs = AppTrust.archiveCertDer(ctx, file.path)
                if (!Trust.sameCert(mine, theirs)) {
                    file.delete()
                    app.log.log(RingLog.E, "apk", "refused update: signing certificate differs from the installed app")
                    throw BridgeError("ลายเซ็นของ APK ใหม่ไม่ตรงกับแอปที่ติดตั้งอยู่ (ถ้าเพิ่งเปลี่ยนกุญแจ ต้องถอนการติดตั้งแล้วติดตั้งใหม่)", "cert_mismatch")
                }
                apk.install(file)
                JSONObject().put("state", "awaiting_user").put("versionCode", code)
            }

            // ---- terminal ----
            "term.open" -> pool.execute { termOpen(send) }
            "term.attach" -> pool.execute {
                val s = app.shell.get(m.optString("sid"))
                if (s == null) {
                    send(JSONObject().put("error", "ไม่พบเซสชัน").put("code", "gone"))
                } else {
                    s.setSink(sinkFor(send))
                    send(JSONObject().put("attach", JSONObject().put("sid", s.id).put("backlog", s.backlog()).put("alive", s.alive())))
                    if (!s.alive()) send(JSONObject().put("exit", JSONObject().put("sid", s.id).put("code", s.exitCode())).put("done", true))
                }
            }
            "term.write" -> {
                val s = app.shell.get(m.optString("sid"))
                val data = m.optString("data")
                if (s == null || !s.alive()) {
                    send(JSONObject().put("error", "เซสชันจบแล้ว").put("code", "gone"))
                } else if (data.length > 16384) {
                    send(JSONObject().put("error", "ข้อความยาวเกินไป"))
                } else {
                    pool.execute {
                        try {
                            s.write(data)
                            send(done())
                        } catch (e: Exception) {
                            send(JSONObject().put("error", e.message ?: "write failed"))
                        }
                    }
                }
            }
            "term.kill" -> {
                app.shell.get(m.optString("sid"))?.kill()
                send(done())
            }
            "term.list" -> {
                val a = JSONArray()
                for (s in app.shell.list()) a.put(JSONObject().put("sid", s.id).put("alive", s.alive()))
                send(done().put("sessions", a).put("granted", termGranted))
            }
            "term.exec" -> asyncCancelable(send, id, op) { flag -> termExec(m, flag) }

            // ---- observability ----
            "log.tail" -> async(send, op) {
                val n = m.optInt("n", 200).coerceIn(1, 500)
                val tag = m.optString("tag")
                val a = JSONArray()
                for (e in app.log.tail(n, RingLog.levelOf(m.optString("level", "D")), tag)) {
                    a.put(JSONObject().put("t", e.ts).put("l", RingLog.levelName(e.level)).put("tag", e.tag).put("msg", e.msg))
                }
                JSONObject().put("lines", a)
            }
            "log.add" -> pool.execute {
                if (logAllowed()) {
                    val tag = "js." + m.optString("tag", "app").filter { it.isLetterOrDigit() || it == '.' || it == '_' }.take(24)
                    app.log.log(RingLog.levelOf(m.optString("level", "I")), tag, m.optString("msg"))
                } else {
                    app.log.incr("log.dropped")
                }
                send(done())
            }
            "log.export" -> async(send, op) { JSONObject().put("text", app.log.export(500)) }
            "log.crash" -> async(send, op) { JSONObject().put("crash", app.log.lastCrash() ?: JSONObject.NULL) }
            "log.clearCrash" -> async(send, op) {
                app.log.clearCrashes()
                JSONObject()
            }
            "metrics" -> async(send, op) { JSONObject().put("metrics", app.metrics()) }

            // ---- godview ----
            "snap.take" -> host.snapshot(m.optString("label")) { r ->
                r.put("done", true)
                send(r)
            }
            "snap.list" -> {
                val a = JSONArray()
                for (s in snaps.list()) a.put(s)
                send(done().put("snaps", a))
            }
            "snap.del" -> send(done().put("deleted", snaps.delete(m.optString("snap"))))

            else -> send(JSONObject().put("error", "ไม่รู้จักคำสั่ง"))
        }
    }

    // ---------- helpers ----------

    /** Schedule work with the cancellation token reserved before dispatch reaches a worker. */
    private fun asyncCancelable(
        send: (JSONObject) -> Unit,
        id: String,
        tag: String,
        llmOperation: Boolean = false,
        block: (AtomicBoolean) -> JSONObject
    ) {
        if (disposed.get()) throw RejectedExecutionException("bridge disposed")
        val flag = requestRegistry.cancellation(id)
            ?: throw IllegalStateException("request cancellation owner missing: $id")
        if (flag.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
        if (llmOperation && !llmCancels.register(id, flag)) {
            throw IllegalStateException("duplicate LLM cancellation owner: $id")
        }
        // Close the race where dispose() starts between request reservation and queue submission.
        if (disposed.get()) {
            flag.set(true)
            if (llmOperation) llmCancels.release(id, flag)
            throw RejectedExecutionException("bridge disposed")
        }
        try {
            async(send, tag) {
                try {
                    if (flag.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
                    block(flag)
                } finally {
                    if (llmOperation) llmCancels.release(id, flag)
                }
            }
        } catch (e: RejectedExecutionException) {
            if (llmOperation) llmCancels.release(id, flag)
            throw e
        }
    }

    /** LLM work has its own registry so bridge disposal cancels only real model owners. */
    private fun llmOp(send: (JSONObject) -> Unit, id: String, tag: String, block: (AtomicBoolean) -> JSONObject) {
        asyncCancelable(send, id, tag, llmOperation = true, block = block)
    }

    private fun async(send: (JSONObject) -> Unit, tag: String, block: () -> JSONObject) {
        pool.execute {
            if (disposed.get()) return@execute
            try {
                val r = block()
                r.put("done", true)
                send(r)
            } catch (e: BridgeError) {
                app.log.log(RingLog.W, "bridge", "$tag: ${e.message}")
                send(JSONObject().put("error", e.message ?: "error").put("code", e.code))
            } catch (e: OtaCore.IncompatibleException) {
                app.log.log(RingLog.W, "ota", "$tag: ${e.message}")
                send(JSONObject().put("error", e.message ?: "incompatible").put("code", "incompatible"))
            } catch (e: Exception) {
                app.log.incr("bridge.errors")
                app.log.log(RingLog.W, "bridge", "$tag failed: ${e.javaClass.simpleName}: ${e.message}")
                send(JSONObject().put("error", e.message ?: e.javaClass.simpleName))
            }
        }
    }

    private fun plainJson(v: Any?): Any? = when {
        v == null || v === JSONObject.NULL -> null
        v is JSONObject -> {
            val out = linkedMapOf<String, Any?>()
            val keys = v.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                out[key] = plainJson(v.opt(key))
            }
            out
        }
        v is JSONArray -> (0 until v.length()).map { plainJson(v.opt(it)) }
        else -> v
    }

    private fun jv(v: Any?): Any = when (v) {
        null -> JSONObject.NULL
        is Map<*, *> -> {
            val o = JSONObject()
            for ((k, x) in v) o.put(k.toString(), jv(x))
            o
        }
        is List<*> -> {
            val a = JSONArray()
            for (x in v) a.put(jv(x))
            a
        }
        else -> v
    }

    private fun core(m: JSONObject): OtaCore {
        val c = OtaCore.Config()
        val fixed = BuildConfig.NINO_REPO
        val repo = if (fixed.isNotEmpty()) fixed else m.optString("repo")
        if (repo.isEmpty()) throw BridgeError("ยังไม่ได้ตั้งค่า GitHub repo (ตั้งค่า owner/repo ก่อน)", "no_repo")
        c.repo = repo
        c.work = File(ctx.cacheDir, "ota-dl")
        c.store = app.store
        c.fetcher = Fetcher(HostPolicy.github(), "NINO/${app.versionName()}")
        c.certDer = AppTrust.certDer(ctx)
        c.requireSignature = !AppTrust.isDebuggable(ctx)
        c.bridgeApi = BRIDGE_API
        val tok = m.optString("token")
        c.token = if (tok.isEmpty()) null else tok
        return OtaCore(c)
    }

    private fun metaJson(m: BundleStore.Meta): JSONObject = JSONObject()
        .put("id", m.id).put("version", m.version).put("commit", m.commit).put("message", m.message)
        .put("builtAt", m.builtAt).put("run", m.run).put("installedAt", m.installedAt).put("size", m.size)
        .put("files", m.files).put("signed", m.signed).put("pinned", m.pinned).put("bad", m.bad)

    private fun stateJson(): JSONObject {
        val s = app.store.snapshot()
        val o = JSONObject()
        o.put("active", s.active)
        o.put("pending", s.pending ?: JSONObject.NULL)
        o.put("prev", s.prev ?: JSONObject.NULL)
        o.put("lastGood", s.lastGood ?: JSONObject.NULL)
        o.put("lastRollback", s.lastRollback ?: JSONObject.NULL)
        o.put("tries", s.tries)
        val h = JSONArray()
        for (m in s.history) h.put(metaJson(m))
        o.put("history", h)
        o.put("back", app.store.stepTarget(-1) ?: JSONObject.NULL)
        o.put("next", app.store.stepTarget(1) ?: JSONObject.NULL)
        o.put("bytes", app.store.totalBytes())
        o.put("repo", BuildConfig.NINO_REPO)
        o.put("requireSignature", !AppTrust.isDebuggable(ctx))
        return o
    }

    @Synchronized
    private fun logAllowed(): Boolean {
        val now = System.currentTimeMillis()
        if (now - logWindowStart > 5000) {
            logWindowStart = now
            logWindowCount = 0
        }
        logWindowCount++
        return logWindowCount <= 100
    }

    // ---------- terminal ----------

    private fun sinkFor(send: (JSONObject) -> Unit): Shell.Sink = object : Shell.Sink {
        override fun onOutput(sid: String, data: String) {
            send(JSONObject().put("out", JSONObject().put("sid", sid).put("data", data)))
        }

        override fun onExit(sid: String, code: Int) {
            send(JSONObject().put("exit", JSONObject().put("sid", sid).put("code", code)).put("done", true))
        }
    }

    private fun termOpen(send: (JSONObject) -> Unit) {
        try {
            if (!termGranted) {
                val r = consent.ask(
                    "เปิดเทอร์มินัลจริง?",
                    "หน้าจอ NINO ขอเปิดเชลล์ของเครื่อง (รันคำสั่งภายในพื้นที่ของแอป NINO เท่านั้น ไม่มีสิทธิ์ root)\n\nอนุญาตเฉพาะเมื่อคุณเป็นคนกดเปิดเอง",
                    false
                )
                if (r == Consent.DENY) {
                    app.log.log(RingLog.W, "term", "terminal denied by user")
                    send(JSONObject().put("error", "ผู้ใช้ปฏิเสธ").put("code", "denied"))
                    return
                }
                termGranted = true
            }
            val s = app.shell.open(sinkFor(send))
            app.log.log(RingLog.I, "term", "session ${s.id} opened")
            send(JSONObject().put("open", JSONObject().put("sid", s.id)))
        } catch (e: Exception) {
            send(JSONObject().put("error", e.message ?: "open failed"))
        }
    }

    private fun termExec(m: JSONObject, cancel: AtomicBoolean? = null): JSONObject {
        val cmd = m.optString("cmd").trim()
        if (cmd.isEmpty() || cmd.length > 4000) throw BridgeError("คำสั่งว่างหรือยาวเกินไป", "bad_cmd")
        val why = Shell.dangerous(cmd)
        if (why != null) {
            app.log.log(RingLog.W, "term", "blocked command ($why): $cmd")
            throw BridgeError("คำสั่งนี้ถูกบล็อกเพื่อความปลอดภัย: $why", "blocked")
        }
        if (cmd.length > 2_000) throw BridgeError("คำสั่งยาวเกินกว่าจะตรวจสอบได้", "cmd_too_long")
        val decision = consent.ask("ให้ NINO รันคำสั่งนี้?", cmd, false)
        if (decision != Consent.ONCE) {
            app.log.log(RingLog.W, "term", "exec denied by user: $cmd")
            throw BridgeError("ผู้ใช้ปฏิเสธการรันคำสั่ง", "denied")
        }
        app.log.log(RingLog.I, "term", "exec: $cmd")
        app.log.incr("term.exec")
        val r = app.shell.exec(cmd, m.optLong("timeoutMs", 30000L).coerceIn(1000L, 120000L), 60000, cancel)
        return JSONObject().put("code", r.code).put("out", r.out).put("timedOut", r.timedOut).put("truncated", r.truncated).put("cancelled", r.cancelled)
    }

    // ---------- unchanged from 2.7: info, vault, http ----------

    private fun info(): JSONObject {
        val o = JSONObject()
        o.put("package", ctx.packageName)
        o.put("sdk", Build.VERSION.SDK_INT)
        o.put("bridge", BRIDGE_API)
        o.put("bundle", app.store.active())
        o.put("repo", BuildConfig.NINO_REPO)
        o.put("debuggable", AppTrust.isDebuggable(ctx))
        o.put("versionCode", AppTrust.installedVersionCode(ctx))
        try {
            o.put("version", ctx.packageManager.getPackageInfo(ctx.packageName, 0).versionName)
            if (Build.VERSION.SDK_INT >= 28) {
                val pi = ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_SIGNING_CERTIFICATES)
                val sig = pi.signingInfo?.apkContentsSigners?.firstOrNull()
                if (sig != null) {
                    val d = MessageDigest.getInstance("SHA-256").digest(sig.toByteArray())
                    o.put("signature", d.joinToString("") { b -> "%02x".format(b) })
                }
            }
        } catch (_: Exception) {}
        return o
    }

    private fun allowed(u: URL): Boolean {
        if (u.protocol == "https") return true
        if (u.protocol != "http") return false
        return try {
            val a = InetAddress.getByName(u.host)
            a.isLoopbackAddress || a.isSiteLocalAddress || a.isLinkLocalAddress
        } catch (e: Exception) {
            false
        }
    }

    private fun http(
        m: JSONObject,
        id: String,
        send: (JSONObject) -> Unit,
        cancellation: AtomicBoolean
    ): JSONObject {
        return if (RustHttpTransport.isReady) {
            httpRust(m, id, send, cancellation)
        } else {
            httpLegacy(m, id, send, cancellation)
        }
    }

    private fun httpRust(
        m: JSONObject,
        id: String,
        send: (JSONObject) -> Unit,
        cancellation: AtomicBoolean
    ): JSONObject {
        var vaultAuthUsed = false
        var responseCode = 0
        val decoder = RustHttpUtf8Decoder()
        app.log.incr("net.requests")
        try {
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            val rawUrl = m.getString("url")
            if (rawUrl.length > 8 * 1024) throw BridgeError("URL ยาวเกินขนาดที่อนุญาต", "request_too_large")
            val url = URL(rawUrl)
            if (url.protocol != "https" && url.protocol != "http") {
                throw BridgeError("รองรับเฉพาะ HTTPS และ HTTP ในเครือข่ายส่วนตัว", "host_blocked")
            }
            val av = m.optString("authVault")
            val ah = m.optString("authHeader")
            val aq = m.optString("authQuery")
            if (av.isNotEmpty() && !allowsVaultTarget(av, url, ah, aq)) {
                throw BridgeError("รหัสในตู้นิรภัยถูกจำกัดให้ใช้กับ HTTPS host และช่องทางยืนยันตัวตนของผู้ให้บริการที่กำหนดเท่านั้น", "vault-host-denied")
            }
            if (av.isNotEmpty() && !Vault.validName(av)) throw IllegalArgumentException("authVault ไม่ถูกต้อง")
            val credential = if (av.isNotEmpty()) vault.get(av) else null
            vaultAuthUsed = av.isNotEmpty() && !credential.isNullOrEmpty()
            val credentialLabel = vaultCredentialLabel(av)
            if (credentialLabel != null && credential.isNullOrEmpty()) {
                throw BridgeError("ไม่พบ $credentialLabel ในตู้นิรภัย กรุณาบันทึกรหัสใหม่", "vault-missing")
            }
            val method = m.optString("method", "GET").uppercase()
            val headers = JSONObject()
            val supplied = m.optJSONObject("headers")
            if (supplied != null) {
                val names = supplied.keys()
                while (names.hasNext()) {
                    val name = names.next()
                    if (!name.equals("host", true) &&
                        !name.equals("authorization", true) &&
                        !(ah.isNotEmpty() && name.equals(ah, true))
                    ) {
                        headers.put(name, supplied.getString(name))
                    }
                }
            }
            if (av.isNotEmpty()) {
                if (ah.isEmpty()) {
                    if (credential != null) headers.put("Authorization", "Bearer $credential")
                } else {
                    if (!AUTH_HEADERS.contains(ah.lowercase())) throw IllegalArgumentException("authHeader ไม่รองรับ")
                    if (credential != null) headers.put(ah, credential)
                }
            }

            val bodyText = m.optString("body", "")
            val body = if (bodyText.isNotEmpty() && method != "GET" && method != "HEAD") {
                bodyText.toByteArray(Charsets.UTF_8)
            } else {
                ByteArray(0)
            }
            if (body.size > 8 * 1024 * 1024) {
                throw BridgeError("เนื้อหาคำขอมีขนาดเกิน 8 MiB", "request_too_large")
            }
            if (headers.length() > 64 || headers.toString().toByteArray(Charsets.UTF_8).size > 64 * 1024) {
                throw BridgeError("ส่วนหัวคำขอมีขนาดเกินขีดจำกัด", "request_headers_too_large")
            }

            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            if (!RustHttpTransport.register(id)) {
                throw BridgeError("ไม่สามารถลงทะเบียน HTTP request ได้", "http_registration")
            }
            if (cancellation.get()) {
                RustHttpTransport.cancel(id)
                throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            }

            val sink = object : RustHttpSink {
                override fun onResponse(status: Int) {
                    responseCode = status
                    send(JSONObject().put("status", status).put("ok", status in 200..299))
                }

                override fun onChunk(bytes: ByteArray) {
                    if (cancellation.get()) return
                    if (!shouldForwardHttpBody(responseCode, vaultAuthUsed)) return
                    val chunk = decoder.push(bytes)
                    if (chunk.isNotEmpty()) {
                        app.log.incr("net.chars", chunk.length.toLong())
                        send(JSONObject().put("chunk", chunk))
                    }
                }
            }

            val error = RustHttpTransport.request(
                id,
                url.toString(),
                method,
                headers.toString(),
                body,
                32L * 1024L * 1024L,
                90_000L,
                sink
            )
            if (cancellation.get() || error == "cancelled") {
                throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            }
            if (error.isNotEmpty()) {
                throw BridgeError(safeHttpErrorMessage(error, vaultAuthUsed), "http_error")
            }
            if (responseCode == 0) throw BridgeError("ไม่ได้รับ HTTP response", "http_error")
            if (shouldForwardHttpBody(responseCode, vaultAuthUsed)) {
                val tail = decoder.finish()
                if (tail.isNotEmpty()) {
                    app.log.incr("net.chars", tail.length.toLong())
                    send(JSONObject().put("chunk", tail))
                }
            }
            return JSONObject()
        } catch (e: BridgeError) {
            app.log.incr("net.errors")
            throw e
        } catch (e: Exception) {
            app.log.incr("net.errors")
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            throw BridgeError(safeHttpErrorMessage(e.message, vaultAuthUsed), "http_error")
        } finally {
            RustHttpTransport.cancel(id)
        }
    }

    private fun httpLegacy(
        m: JSONObject,
        id: String,
        send: (JSONObject) -> Unit,
        cancellation: AtomicBoolean
    ): JSONObject {
        var c: HttpURLConnection? = null
        var vaultAuthUsed = false
        app.log.incr("net.requests")
        try {
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            val url = URL(m.getString("url"))
            if (!allowed(url)) {
                throw BridgeError(
                    "นโยบายความปลอดภัยบล็อกที่อยู่นี้ (http อนุญาตเฉพาะเครื่องนี้/เครือข่ายในบ้าน)",
                    "host_blocked"
                )
            }
            val av = m.optString("authVault")
            val ah = m.optString("authHeader")
            val aq = m.optString("authQuery")
            if (av.isNotEmpty() && !allowsVaultTarget(av, url, ah, aq)) {
                throw BridgeError("รหัสในตู้นิรภัยถูกจำกัดให้ใช้กับ HTTPS host และช่องทางยืนยันตัวตนของผู้ให้บริการที่กำหนดเท่านั้น", "vault-host-denied")
            }
            if (av.isNotEmpty() && !Vault.validName(av)) throw IllegalArgumentException("authVault ไม่ถูกต้อง")
            val credential = if (av.isNotEmpty()) vault.get(av) else null
            vaultAuthUsed = av.isNotEmpty() && !credential.isNullOrEmpty()
            val credentialLabel = vaultCredentialLabel(av)
            if (credentialLabel != null && credential.isNullOrEmpty()) {
                throw BridgeError("ไม่พบ $credentialLabel ในตู้นิรภัย กรุณาบันทึกรหัสใหม่", "vault-missing")
            }
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            val connection = url.openConnection() as HttpURLConnection
            c = connection
            // Register before any blocking connection or body operation. Cancellation can now
            // always find the connection; the token check closes cancel-before-registration.
            jobs[id] = connection
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 15000
            connection.readTimeout = 90000
            val method = m.optString("method", "GET").uppercase()
            connection.requestMethod = method
            val hs = m.optJSONObject("headers")
            if (hs != null) {
                val names = hs.keys()
                while (names.hasNext()) {
                    val k = names.next()
                    if (!k.equals("host", true) && !k.equals("authorization", true) && !(ah.isNotEmpty() && k.equals(ah, true))) {
                        connection.setRequestProperty(k, hs.getString(k))
                    }
                }
            }
            if (av.isNotEmpty()) {
                if (ah.isEmpty()) {
                    if (credential != null) connection.setRequestProperty("Authorization", "Bearer $credential")
                } else {
                    if (!AUTH_HEADERS.contains(ah.lowercase())) throw IllegalArgumentException("authHeader ไม่รองรับ")
                    if (credential != null) connection.setRequestProperty(ah, credential)
                }
            }
            val body = m.optString("body", "")
            if (body.isNotEmpty() && method != "GET" && method != "HEAD") {
                connection.doOutput = true
                connection.outputStream.use {
                    if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
                    it.write(body.toByteArray(Charsets.UTF_8))
                }
            }
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            val code = connection.responseCode
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            send(JSONObject().put("status", code).put("ok", code in 200..299))
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            // Error bodies from authenticated gateways may echo request URLs or auth details.
            if (stream != null && shouldForwardHttpBody(code, vaultAuthUsed)) {
                InputStreamReader(stream, Charsets.UTF_8).use { reader ->
                    val buf = CharArray(4096)
                    while (true) {
                        if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
                        val count = reader.read(buf)
                        if (count < 0) break
                        app.log.incr("net.chars", count.toLong())
                        send(JSONObject().put("chunk", String(buf, 0, count)))
                    }
                }
            }
            return JSONObject()
        } catch (e: Exception) {
            app.log.incr("net.errors")
            if (cancellation.get()) throw BridgeError("คำขอถูกยกเลิก", "cancelled")
            if (e is BridgeError) throw e
            throw BridgeError(safeHttpErrorMessage(e.message, vaultAuthUsed), "http_error")
        } finally {
            val connection = c
            if (connection != null) jobs.remove(id, connection)
            connection?.disconnect()
        }
    }
}
