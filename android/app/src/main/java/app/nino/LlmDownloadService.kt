package app.nino

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import org.json.JSONObject
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Owns model downloads independently of HomeActivity/WebView lifetime.
 * Every payload is still downloaded by NinoLlm's pinned, resumable, SHA-256 verified path.
 */
class LlmDownloadService : Service() {
    companion object {
        private const val ACTION_START = "app.nino.llm.DOWNLOAD"
        private const val ACTION_CANCEL = "app.nino.llm.CANCEL"
        private const val EXTRA_MODEL = "model"
        private const val PREFS = "nino_llm_download"
        private const val NOTIFICATION_ID = 7312
        private const val CHANNEL_ID = "nino_llm_downloads"

        @Volatile private var activeCancel: AtomicBoolean? = null
        @Volatile private var activeModel: String? = null

        private fun preferences(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

        private fun writeState(
            context: Context,
            state: String,
            model: String,
            progress: Int,
            error: String = ""
        ) {
            preferences(context).edit()
                .putString("state", state)
                .putString("model", model)
                .putInt("progress", progress.coerceIn(0, 100))
                .putString("error", error.take(80))
                .putLong("updatedAt", System.currentTimeMillis())
                .commit()
        }

        fun snapshot(context: Context): JSONObject {
            val p = preferences(context)
            return JSONObject()
                .put("state", p.getString("state", "idle"))
                .put("model", p.getString("model", ""))
                .put("progress", p.getInt("progress", 0))
                .put("error", p.getString("error", ""))
                .put("updatedAt", p.getLong("updatedAt", 0L))
        }

        /** Call only from a visible, user-initiated screen. */
        fun start(context: Context, model: String): Boolean {
            if (!NinoLlm.SPECS.containsKey(model)) return false
            val running = activeCancel
            if (running != null) return !running.get() && activeModel == model
            val state = snapshot(context)
            val spec = NinoLlm.SPECS.getValue(model)
            if (NinoApp.instance.llm.isVerifiedInstalled(spec)) {
                writeState(context, "ready", model, 100)
                return true
            }
            // Clear stale terminal state before scheduling; await() must not read a previous model's "ready".
            val resumeProgress = if (state.optString("model") == model) state.optInt("progress", 0) else 0
            writeState(context, "queued", model, resumeProgress.coerceIn(0, 99))
            val intent = Intent(context, LlmDownloadService::class.java)
                .setAction(ACTION_START)
                .putExtra(EXTRA_MODEL, model)
            return try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    ContextCompat.startForegroundService(context, intent)
                } else {
                    context.startService(intent)
                }
                true
            } catch (_: Exception) {
                writeState(context, "error", model, state.optInt("progress", 0), "SERVICE_START_FAILED")
                false
            }
        }

        /** User cancellation is distinct from Activity/WebView teardown. */
        fun cancel(context: Context) {
            activeCancel?.set(true)
            try {
                context.startService(Intent(context, LlmDownloadService::class.java).setAction(ACTION_CANCEL))
            } catch (_: Exception) {
                val model = activeModel ?: snapshot(context).optString("model")
                writeState(context, "cancelled", model, snapshot(context).optInt("progress", 0), "CANCELLED")
            }
        }

        /**
         * Waits for the foreground service without owning the transfer. Interrupting this waiter
         * (for example when an Activity is destroyed) never cancels the service itself.
         */
        fun await(
            context: Context,
            model: String,
            requestCancelled: AtomicBoolean,
            onProgress: (Int) -> Unit
        ) {
            if (!start(context, model)) throw LlmError("BUSY")
            var lastProgress = -1
            val queuedAt = System.currentTimeMillis()
            while (true) {
                if (requestCancelled.get() || Thread.currentThread().isInterrupted) {
                    throw LlmError("CANCELLED")
                }
                val state = snapshot(context)
                val currentModel = state.optString("model")
                if (currentModel.isNotEmpty() && currentModel != model && state.optString("state") == "downloading") {
                    throw LlmError("BUSY")
                }
                if (state.optString("state") == "queued" &&
                    System.currentTimeMillis() - queuedAt > 30_000L
                ) {
                    throw LlmError("SERVICE_START_FAILED")
                }
                val progress = state.optInt("progress", 0).coerceIn(0, 100)
                if (progress != lastProgress) {
                    lastProgress = progress
                    onProgress(progress)
                }
                when (state.optString("state")) {
                    "ready" -> return
                    "error" -> throw LlmError(state.optString("error").ifBlank { "DOWNLOAD_HTTP" })
                    "cancelled" -> throw LlmError("CANCELLED")
                }
                try {
                    Thread.sleep(250L)
                } catch (_: InterruptedException) {
                    Thread.currentThread().interrupt()
                    throw LlmError("CANCELLED")
                }
            }
        }
    }

    private val executor = Executors.newSingleThreadExecutor()
    private var startId = 0
    private var cancelToken: AtomicBoolean? = null
    private var modelId: String = ""

    override fun onCreate() {
        super.onCreate()
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            manager.createNotificationChannel(
                NotificationChannel(CHANNEL_ID, "NINO model downloads", NotificationManager.IMPORTANCE_LOW)
                    .apply { description = "Progress for on-device language model downloads" }
            )
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        this.startId = startId
        if (intent?.action == ACTION_CANCEL) {
            if (cancelToken != null) {
                cancelToken?.set(true)
            } else {
                val current = snapshot(this)
                writeState(this, "cancelled", current.optString("model"), current.optInt("progress", 0), "CANCELLED")
                stopSelf(startId)
            }
            return START_NOT_STICKY
        }

        val requested = intent?.getStringExtra(EXTRA_MODEL).orEmpty()
        val spec = NinoLlm.SPECS[requested]
        if (spec == null) {
            writeState(this, "error", requested, 0, "UNKNOWN_MODEL")
            stopSelf(startId)
            return START_NOT_STICKY
        }
        val existing = activeCancel
        if (existing != null) {
            // A cancelled worker may still be unwinding. Do not start a second task until its
            // finally block releases its own token; this prevents the old task clearing new state.
            if (!existing.get() && activeModel == requested) return START_REDELIVER_INTENT
            return START_NOT_STICKY
        }

        modelId = requested
        cancelToken = AtomicBoolean(false)
        activeCancel = cancelToken
        activeModel = requested
        writeState(this, "downloading", requested, snapshot(this).optInt("progress", 0).coerceAtMost(99))
        startForegroundCompat(notification(requested, 0))

        val token = cancelToken ?: AtomicBoolean(true)
        executor.execute {
            try {
                NinoApp.instance.llm.download(requested, token) { pct ->
                    writeState(this, "downloading", requested, pct)
                    (getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager)
                        .notify(NOTIFICATION_ID, notification(requested, pct))
                }
                if (token.get()) throw LlmError("CANCELLED")
                if (!NinoApp.instance.llm.isVerifiedInstalled(spec)) throw LlmError("CHECKSUM")
                writeState(this, "ready", requested, 100)
            } catch (e: LlmError) {
                val state = if (e.code == "CANCELLED") "cancelled" else "error"
                writeState(this, state, requested, snapshot(this).optInt("progress", 0), e.code)
            } catch (_: Throwable) {
                writeState(this, "error", requested, snapshot(this).optInt("progress", 0), "DOWNLOAD_HTTP")
            } finally {
                if (activeCancel === token) {
                    activeCancel = null
                    activeModel = null
                }
                if (cancelToken === token) cancelToken = null
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf(this.startId)
            }
        }
        return START_REDELIVER_INTENT
    }

    private fun notification(model: String, progress: Int): Notification {
        val cancelIntent = PendingIntent.getService(
            this, 7313,
            Intent(this, LlmDownloadService::class.java).setAction(ACTION_CANCEL),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val name = NinoLlm.SPECS[model]?.name ?: "โมเดลภาษา"
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle("NINO · ดาวน์โหลด $name")
            .setContentText(if (progress >= 100) "ตรวจสอบไฟล์เรียบร้อย" else "กำลังดาวน์โหลด $progress% · ปิดหน้าแอปได้")
            .setProgress(100, progress.coerceIn(0, 100), false)
            .setOngoing(progress < 100)
            .setOnlyAlertOnce(true)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "ยกเลิก", cancelIntent)
            .build()
    }

    private fun startForegroundCompat(notification: Notification) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        // Do not mark the persisted transfer cancelled here: Android may recreate a redelivered
        // service, and NinoLlm resumes from its app-private .part file.
        val token = cancelToken
        token?.set(true)
        if (activeCancel === token) {
            activeCancel = null
            activeModel = null
        }
        cancelToken = null
        executor.shutdownNow()
        super.onDestroy()
    }
}
