package app.nino

import android.content.ComponentName
import android.content.Context
import android.net.Uri
import android.provider.OpenableColumns
import androidx.core.content.ContextCompat
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.SecureRandom

/**
 * Audio files the person adds from the device. Each file is copied into the app's own folder, then played by
 * PlaybackService through a MediaController, so it keeps playing after the home key or a screen lock.
 * Methods that touch the controller must run on the main thread. [add] does file I/O and runs on a worker thread.
 */
class LocalAudio(context: Context) {
    private val app = context.applicationContext
    private val dir = File(app.filesDir, "audio").apply { mkdirs() }
    private val indexFile = File(dir, "index.json")
    private var controller: MediaController? = null
    private var connecting = false
    private val waiting = ArrayList<(MediaController?) -> Unit>()

    companion object {
        const val MAX_BYTES = 200L * 1024 * 1024
        private val ID_RE = Regex("[0-9a-f]{16}")
        private const val HEX = "0123456789abcdef"
    }

    private fun readIndex(): JSONArray = try {
        JSONArray(indexFile.readText())
    } catch (e: Exception) {
        JSONArray()
    }

    private fun writeIndex(a: JSONArray) = indexFile.writeText(a.toString())

    private fun newId(): String {
        val r = SecureRandom()
        return buildString { repeat(16) { append(HEX[r.nextInt(16)]) } }
    }

    /** Copies the picked file into the app and returns {id, name}. Throws IllegalArgumentException when it is too big. */
    fun add(uri: Uri): JSONObject {
        var name = "ไฟล์เสียง"
        app.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            val col = c.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (c.moveToFirst() && col >= 0 && !c.isNull(col)) name = c.getString(col)
        }
        val id = newId()
        val ext = name.substringAfterLast('.', "").lowercase().filter { it.isLetterOrDigit() }.take(5)
        val file = File(dir, if (ext.isEmpty()) id else "$id.$ext")
        var copied = 0L
        try {
            val input = app.contentResolver.openInputStream(uri) ?: throw java.io.IOException("open")
            input.use { inp ->
                file.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = inp.read(buf)
                        if (n < 0) break
                        copied += n
                        if (copied > MAX_BYTES) throw IllegalArgumentException("ไฟล์ใหญ่เกิน 200 MB")
                        out.write(buf, 0, n)
                    }
                }
            }
        } catch (e: Exception) {
            file.delete()
            throw e
        }
        val arr = readIndex()
        arr.put(JSONObject().put("id", id).put("name", name).put("file", file.name))
        writeIndex(arr)
        return JSONObject().put("id", id).put("name", name)
    }

    /** Files still on disk, as [{id, name}]. */
    fun list(): JSONArray {
        val out = JSONArray()
        val a = readIndex()
        for (i in 0 until a.length()) {
            val o = a.getJSONObject(i)
            if (File(dir, o.getString("file")).exists()) {
                out.put(JSONObject().put("id", o.getString("id")).put("name", o.getString("name")))
            }
        }
        return out
    }

    private fun lookup(id: String): JSONObject? {
        if (!ID_RE.matches(id)) return null
        val a = readIndex()
        for (i in 0 until a.length()) {
            val o = a.getJSONObject(i)
            if (o.getString("id") == id && File(dir, o.getString("file")).exists()) return o
        }
        return null
    }

    /** Gives the controller to [block], or null when the service could not be reached. Main thread only. */
    fun withController(block: (MediaController?) -> Unit) {
        val c = controller
        if (c != null && c.isConnected) {
            block(c)
            return
        }
        controller = null
        waiting.add(block)
        if (connecting) return
        connecting = true
        val future = MediaController.Builder(
            app,
            SessionToken(app, ComponentName(app, PlaybackService::class.java))
        ).buildAsync()
        future.addListener({
            connecting = false
            val built = try { future.get() } catch (e: Exception) { null }
            if (built != null) controller = built
            val pending = ArrayList(waiting)
            waiting.clear()
            pending.forEach { it(built) }
        }, ContextCompat.getMainExecutor(app))
    }

    /** Starts the file [id]. [done] gets null on success or a short reason. */
    fun play(id: String, done: (String?) -> Unit) {
        val o = lookup(id) ?: return done("ไม่พบไฟล์เสียง")
        val file = File(dir, o.getString("file"))
        val name = o.getString("name")
        withController { c ->
            if (c == null) return@withController done("เล่นไม่ได้ ลองอีกครั้ง")
            c.setMediaItem(
                MediaItem.Builder()
                    .setMediaId(id)
                    .setUri(Uri.fromFile(file))
                    .setMediaMetadata(MediaMetadata.Builder().setTitle(name).build())
                    .build()
            )
            c.prepare()
            c.play()
            done(null)
        }
    }

    /** Runs a playback action: toggle, pause, play, stop or seek (seconds). [done] gets the new state, or null when unreachable. */
    fun control(act: String, sec: Double, done: (JSONObject?) -> Unit) {
        withController { c ->
            if (c == null) return@withController done(null)
            when (act) {
                "toggle" -> if (c.isPlaying) c.pause() else c.play()
                "pause" -> c.pause()
                "play" -> c.play()
                "stop" -> {
                    c.stop()
                    c.clearMediaItems()
                }
                "seek" -> c.seekTo((sec * 1000).toLong().coerceAtLeast(0L))
            }
            done(state(c))
        }
    }

    /** Current state for the web layer. Starts the service only when asked. */
    fun snapshot(done: (JSONObject) -> Unit) = withController { c -> done(state(c)) }

    private fun state(c: MediaController?): JSONObject {
        val o = JSONObject().put("item", "").put("playing", false).put("pos", 0.0).put("dur", 0.0).put("ended", false)
        if (c == null) return o
        val d = c.duration
        return o.put("item", c.currentMediaItem?.mediaId ?: "")
            .put("playing", c.isPlaying)
            .put("pos", c.currentPosition / 1000.0)
            .put("dur", if (d == C.TIME_UNSET || d < 0) 0.0 else d / 1000.0)
            .put("ended", c.playbackState == Player.STATE_ENDED)
    }
}
