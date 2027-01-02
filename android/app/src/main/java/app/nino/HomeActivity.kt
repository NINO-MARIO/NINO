package app.nino

import android.app.Activity
import android.app.ActivityManager
import android.app.AlertDialog
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.TypedValue
import android.view.Gravity
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import app.nino.core.Shell
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * หน้าโฮมของ NINO (H2a-H3): หน้าจอเริ่มต้นของเครื่องเมื่อผู้ใช้เลือก NINO เป็นหน้าเริ่มต้น
 * H3: เต็มจอ ซ่อนแถบสถานะและแถบนำทางของเครื่อง (ปัดขอบจอเพื่อให้แถบกลับมาชั่วคราว)
 * หน้านี้เป็นไฟล์ในแอปเอง (assets/home) ไม่ขึ้นกับชุดอัปเดตเว็บ OTA
 * หน้าเว็บโฮมไม่เรียกเครือข่ายเองและบล็อกลิงก์ภายนอก; การดาวน์โหลดโมเดลทำผ่าน NativeLlm เฉพาะเมื่อผู้ใช้กดยืนยัน
 * ข้อความวินิจฉัย (diag): แถบเล็กที่มุมล่าง แสดงสถานะการโหลดและข้อผิดพลาดของหน้าโฮม ชั่วคราวเพื่อหาสาเหตุ
 */
internal object HomeLlmEventMessage {
    private val allowedCallbacks = setOf(
        "ninoHomeLlmDone",
        "ninoHomeLlmError",
        "ninoHomeLlmProgress",
        "ninoHomeLlmChunk"
    )

    fun build(name: String, payloadJson: String): String? {
        if (name !in allowedCallbacks) return null
        val payload = try { JSONObject(payloadJson) } catch (_: Exception) { return null }
        return JSONObject()
            .put("type", "nino-home-llm")
            .put("name", name)
            .put("payload", payload)
            .toString()
    }
}

internal object HomeSaveUriPolicy {
    fun allows(
        scheme: String?,
        authority: String?,
        normalizedPath: java.nio.file.Path,
        providerPackage: String?,
        applicationPackage: String,
        hasWritePermission: Boolean
    ): Boolean =
        scheme?.equals("content", ignoreCase = true) == true &&
            !authority.isNullOrBlank() &&
            !providerPackage.isNullOrBlank() &&
            providerPackage != applicationPackage &&
            hasWritePermission &&
            !normalizedPath.startsWith(java.nio.file.Paths.get("/data")) &&
            !normalizedPath.startsWith(java.nio.file.Paths.get("/proc")) &&
            !normalizedPath.startsWith(java.nio.file.Paths.get("/sys"))
}

class HomeActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/home/index.html"
        private const val DIAG_LINES = 8
        private const val RENDER_MS = 200L
        private const val COLLAPSE_MS = 1000L
        // Shared across Activity recreation so renderer crash retries are bounded process-wide.
        private val renderDeaths = ArrayList<Long>()
    }

    private var web: WebView? = null
    private var diagView: TextView? = null
    private val diagLines = ArrayList<String>()
    private val ui = Handler(Looper.getMainLooper())
    private var t0 = 0L
    private var progress = -1
    private var collapsed = false
    private var hadProblem = false
    private var renderQueued = false
    private var terminalGranted = false
    @Volatile
    private var terminalDestroyed = false
    private val terminalSessions = ConcurrentHashMap<String, Shell.Session>()
    // Keep the active shell session and a bounded output tail alive while only the WebView renderer is replaced.
    @Volatile private var activeTerminalSessionId: String? = null
    private val terminalOutputLock = Any()
    private val terminalOutput = StringBuilder()
    private var homeRoot: FrameLayout? = null
    private val llmExecutor = Executors.newSingleThreadExecutor()
    private val llmJobs = ConcurrentHashMap<String, AtomicBoolean>()
    private val llm: NinoLlm get() = NinoApp.instance.llm
    private val renderTask = Runnable { renderQueued = false; renderDiag() }
    private val collapseTask = Runnable { collapsed = true; scheduleRender() }
    private lateinit var loader: WebViewAssetLoader
    private var homeLlmReplyProxy: JavaScriptReplyProxy? = null

    private fun safeLlmRequestId(raw: String): String? =
        raw.takeIf { it.matches(Regex("^[A-Za-z0-9_-]{1,64}$")) }

    private fun homeLlmEvent(name: String, payload: JSONObject) {
        val message = HomeLlmEventMessage.build(name, payload.toString()) ?: return
        ui.post {
            if (!terminalDestroyed) homeLlmReplyProxy?.postMessage(message)
        }
    }

    private fun startHomeLlmJob(requestId: String, operation: String, work: (AtomicBoolean) -> JSONObject) {
        val id = safeLlmRequestId(requestId) ?: return
        val cancel = AtomicBoolean(false)
        if (llmJobs.putIfAbsent(id, cancel) != null) {
            homeLlmEvent("ninoHomeLlmError", JSONObject().put("id", id).put("operation", operation).put("code", "DUPLICATE_REQUEST"))
            return
        }
        try {
            llmExecutor.execute {
                try {
                    if (cancel.get()) throw LlmError("CANCELLED")
                    val result = work(cancel)
                    if (cancel.get()) throw LlmError("CANCELLED")
                    homeLlmEvent("ninoHomeLlmDone", JSONObject().put("id", id).put("operation", operation).put("result", result))
                } catch (e: LlmError) {
                    homeLlmEvent("ninoHomeLlmError", JSONObject().put("id", id).put("operation", operation).put("code", e.code))
                } catch (_: Throwable) {
                    homeLlmEvent("ninoHomeLlmError", JSONObject().put("id", id).put("operation", operation).put("code", "INFERENCE_FAILED"))
                } finally {
                    llmJobs.remove(id, cancel)
                }
            }
        } catch (_: Exception) {
            llmJobs.remove(id, cancel)
            homeLlmEvent("ninoHomeLlmError", JSONObject().put("id", id).put("operation", operation).put("code", "BUSY"))
        }
    }

    private fun cancelHomeLlmJobs() {
        llmJobs.entries.forEach { entry ->
            try { llm.cancelGeneration(entry.key, entry.value) }
            catch (_: Throwable) { entry.value.set(true) }
        }
    }

    private fun openMainActivity(agentMode: String? = null, openNds: Boolean = false) {
        cancelHomeLlmJobs()
        try {
            llmExecutor.execute {
                try { NinoApp.instance.unloadLlmIfInitialized() } catch (_: Throwable) { }
                ui.post {
                    if (!terminalDestroyed) {
                        val intent = Intent(this@HomeActivity, MainActivity::class.java)
                            .putExtra(MainActivity.EXTRA_SKIP_INTRO, true)
                        if (agentMode != null) intent.putExtra(MainActivity.EXTRA_AGENT_MODE, agentMode)
                        if (openNds) intent.putExtra(MainActivity.EXTRA_OPEN_NDS, true)
                        startActivity(intent)
                    }
                }
            }
        } catch (_: Exception) {
            val intent = Intent(this@HomeActivity, MainActivity::class.java)
                .putExtra(MainActivity.EXTRA_SKIP_INTRO, true)
            if (agentMode != null) intent.putExtra(MainActivity.EXTRA_AGENT_MODE, agentMode)
            if (openNds) intent.putExtra(MainActivity.EXTRA_OPEN_NDS, true)
            runOnUiThread { startActivity(intent) }
        }
    }

    /** สะพานของหน้าโฮม: เปิดแอปของ NINO/แอปอื่น และคุยกับโมเดลภาษาในเครื่องผ่าน NinoLlm เดิม */
    inner class HomeBridge {
        @JavascriptInterface
        fun openNino() {
            openMainActivity()
        }

        @JavascriptInterface
        fun openAgent(mode: String) {
            openMainActivity(if (mode == "terminal") "terminal" else "code")
        }

        /** สถานะโมเดลแบบอะซิงโครนัส ไม่บล็อก WebView UI thread */
        @JavascriptInterface
        fun llmStatus(requestId: String) {
            startHomeLlmJob(requestId, "status") { cancel ->
                if (cancel.get()) throw LlmError("CANCELLED")
                JSONObject().put("status", llm.status())
            }
        }

        /** ดาวน์โหลดเฉพาะโมเดลที่ pin ไว้ใน NinoLlm และตรวจ SHA-256 ตามระบบเดิม */
        @JavascriptInterface
        fun llmDownload(requestId: String, model: String) {
            startHomeLlmJob(requestId, "download") { cancel ->
                val spec = NinoLlm.SPECS[model] ?: throw LlmError("UNKNOWN_MODEL")
                if (!llm.libraryOk()) throw LlmError("UNSUPPORTED_DEVICE")
                LlmDownloadService.await(this@HomeActivity, model, cancel) { pct ->
                    homeLlmEvent("ninoHomeLlmProgress", JSONObject().put("id", requestId).put("operation", "download").put("progress", pct))
                }
                if (!llm.isVerifiedInstalled(spec)) throw LlmError("CHECKSUM")
                JSONObject().put("status", llm.status())
            }
        }

        @JavascriptInterface
        fun llmDownloadCancel() {
            LlmDownloadService.cancel(this@HomeActivity)
        }

        @JavascriptInterface
        fun llmDelete(requestId: String, model: String) {
            startHomeLlmJob(requestId, "delete") {
                JSONObject().put("deleted", llm.delete(model)).put("status", llm.status())
            }
        }

        /** โหลดโมเดลที่ติดตั้งแล้ว โดยตรวจ RAM ก่อนเรียก native inference */
        @JavascriptInterface
        fun llmLoad(requestId: String, model: String) {
            startHomeLlmJob(requestId, "load") { cancel ->
                val spec = NinoLlm.SPECS[model] ?: throw LlmError("UNKNOWN_MODEL")
                if (!llm.libraryOk()) throw LlmError("UNSUPPORTED_DEVICE")
                if (!llm.isInstalled(spec)) throw LlmError("NOT_INSTALLED")
                val am = getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                if (am != null) {
                    val info = ActivityManager.MemoryInfo()
                    am.getMemoryInfo(info)
                    val needBytes = (spec.bytes / (1024.0 * 1024.0) * 1.5 + 448.0) * 1024.0 * 1024.0
                    if (info.availMem.toDouble() < needBytes) throw LlmError("LOW_MEMORY")
                }
                if (cancel.get()) throw LlmError("CANCELLED")
                llm.load(model, true)
                JSONObject().put("loaded", true).put("status", llm.status())
            }
        }

        /** ส่งเฉพาะบทสนทนาที่มีขนาดจำกัดเข้า llama.cpp และสตรีมข้อความกลับไปยังฟองคำพูด */
        @JavascriptInterface
        fun llmChat(requestId: String, model: String, messagesJson: String, maxTokens: Int, temperature: Double) {
            val id = safeLlmRequestId(requestId) ?: return
            startHomeLlmJob(id, "chat") { cancel ->
                val spec = NinoLlm.SPECS[model] ?: throw LlmError("UNKNOWN_MODEL")
                if (!llm.libraryOk()) throw LlmError("UNSUPPORTED_DEVICE")
                if (!llm.isInstalled(spec)) throw LlmError("NOT_INSTALLED")
                if (messagesJson.length > 12000) throw LlmError("INPUT_TOO_LARGE")
                val messages = try { JSONArray(messagesJson) } catch (_: Exception) { throw LlmError("INVALID_INPUT") }
                if (messages.length() !in 1..12) throw LlmError("INVALID_INPUT")
                var totalChars = 0
                for (i in 0 until messages.length()) {
                    val item = messages.optJSONObject(i) ?: throw LlmError("INVALID_INPUT")
                    val role = item.optString("role")
                    val content = item.optString("content")
                    if (role !in setOf("system", "user", "assistant") || content.length > 4000) throw LlmError("INVALID_INPUT")
                    totalChars += content.length
                }
                if (totalChars > 6000) throw LlmError("INPUT_TOO_LARGE")
                llm.chat(
                    id, model, messages, maxTokens.coerceIn(32, 384),
                    temperature.coerceIn(0.0, 1.5), false, cancel
                ) { chunk ->
                    homeLlmEvent("ninoHomeLlmChunk", JSONObject().put("id", requestId).put("text", chunk))
                }
            }
        }

        @JavascriptInterface
        fun llmCancel(requestId: String) {
            val id = safeLlmRequestId(requestId) ?: return
            val cancel = llmJobs[id] ?: return
            try { llm.cancelGeneration(id, cancel) }
            catch (_: Throwable) { cancel.set(true) }
        }

        @JavascriptInterface
        fun llmUnload(requestId: String) {
            startHomeLlmJob(requestId, "unload") {
                llm.unload()
                JSONObject().put("unloaded", true)
            }
        }

        @JavascriptInterface
        fun openNds() {
            runOnUiThread {
                startActivity(Intent(this@HomeActivity, NdsActivity::class.java))
            }
        }

        @JavascriptInterface
        fun openSettings() {
            runOnUiThread { startActivity(Intent(this@HomeActivity, SettingsActivity::class.java)) }
        }

        @JavascriptInterface
        fun openStore() {
            runOnUiThread { startActivity(Intent(this@HomeActivity, StoreActivity::class.java)) }
        }

        @JavascriptInterface
        fun listApps(): String = AppInfo.launchableJson(this@HomeActivity)

        @JavascriptInterface
        fun launchApp(pkg: String) {
            val target = pkg.take(256)
            cancelHomeLlmJobs()
            if (target == packageName) {
                runOnUiThread { if (!terminalDestroyed) openMainActivity() }
                return
            }
            try {
                // Release the large local model before handing the device to a user-installed app.
                llmExecutor.execute {
                    try { NinoApp.instance.unloadLlmIfInitialized() } catch (_: Throwable) { }
                    ui.post {
                        if (!terminalDestroyed) AppInfo.launch(this@HomeActivity, target)
                    }
                }
            } catch (_: Exception) {
                runOnUiThread { if (!terminalDestroyed) AppInfo.launch(this@HomeActivity, target) }
            }
        }

        @JavascriptInterface
        fun termOpen() {
            runOnUiThread {
                if (terminalGranted) {
                    openTerminalSession()
                    return@runOnUiThread
                }
                AlertDialog.Builder(this@HomeActivity)
                    .setTitle("เปิดเทอร์มินัล")
                    .setMessage("อนุญาตให้เปิดเชลล์จริงบนเครื่องและรันคำสั่งบรรทัดต่อบรรทัด?")
                    .setPositiveButton("อนุญาต") { _, _ ->
                        terminalGranted = true
                        openTerminalSession()
                    }
                    .setNegativeButton("ยกเลิก") { _, _ -> terminalCallback("ninoHomeTerminalOpened", "''") }
                    .show()
            }
        }

        @JavascriptInterface
        fun termWrite(sid: String, data: String) {
            val s = terminalSessions[sid]
            if (s == null) {
                terminalText("เซสชันจบแล้ว กดเริ่มใหม่เพื่อเปิดเทอร์มินัล\n")
                ui.post { terminalCallback("ninoHomeTerminalDone", "") }
                return
            }
            val why = Shell.dangerous(data)
            if (why != null) {
                terminalText("คำสั่งถูกบล็อกเพื่อความปลอดภัย: $why\n")
                ui.post { terminalCallback("ninoHomeTerminalDone", "") }
                return
            }
            Thread {
                try {
                    s.write(data + "\n")
                    ui.post { terminalCallback("ninoHomeTerminalDone", "") }
                } catch (e: Exception) {
                    terminalText("เขียนคำสั่งไม่สำเร็จ: ${e.message}\n")
                    ui.post { terminalCallback("ninoHomeTerminalDone", "") }
                }
            }.apply { isDaemon = true }.start()
        }

        @JavascriptInterface
        fun termKill(sid: String) {
            val s = terminalSessions.remove(sid)
            if (activeTerminalSessionId == sid) {
                activeTerminalSessionId = null
                synchronized(terminalOutputLock) { terminalOutput.setLength(0) }
            }
            s?.kill()
        }

        private fun openTerminalSession() {
            if (terminalDestroyed) {
                ui.post { terminalCallback("ninoHomeTerminalOpened", "''") }
                return
            }
            synchronized(terminalOutputLock) { terminalOutput.setLength(0) }
            Thread {
                try {
                    val s = NinoApp.instance.shell.open(object : Shell.Sink {
                        override fun onOutput(sid: String, data: String) {
                            synchronized(terminalOutputLock) {
                                terminalOutput.append(data)
                                if (terminalOutput.length > 65_536) terminalOutput.delete(0, terminalOutput.length - 65_536)
                            }
                            terminalText(data)
                        }
                        override fun onExit(sid: String, code: Int) {
                            terminalSessions.remove(sid)
                            if (activeTerminalSessionId == sid) activeTerminalSessionId = null
                            ui.post {
                                terminalCallback(
                                    "ninoHomeTerminalExit",
                                    JSONObject().put("sid", sid).put("code", code).toString()
                                )
                            }
                        }
                    })
                    if (terminalDestroyed) {
                        s.kill()
                        ui.post { terminalCallback("ninoHomeTerminalOpened", "''") }
                        return@Thread
                    }
                    terminalSessions[s.id] = s
                    activeTerminalSessionId = s.id
                    ui.post {
                        terminalCallback("ninoHomeTerminalOpened", JSONObject.quote(s.id))
                    }
                } catch (e: Exception) {
                    terminalText("เปิดเชลล์ไม่สำเร็จ: ${e.message}\n")
                    ui.post {
                        terminalCallback("ninoHomeTerminalOpened", "''")
                    }
                }
            }.apply { isDaemon = true }.start()
        }

        private fun terminalText(text: String) {
            ui.post {
                terminalCallback("ninoHomeTerminalOutput", JSONObject.quote(text.take(65536)))
            }
        }

        private fun terminalCallback(name: String, arg: String) {
            web?.evaluateJavascript("window.$name($arg)", null)
        }

        /** หน้าโฮมส่งความคืบหน้าการโหลดฉากลงแถบ LOG (ข้อความสั้นๆ เท่านั้น) */
        @JavascriptInterface
        fun sceneLog(msg: String) {
            val text = msg.take(120)
            runOnUiThread { diag("ฉาก: $text") }
        }
    }

    /** เวลาตั้งแต่เปิดหน้าโฮม (มิลลิวินาที) ใช้วัดว่าเข้าแอปช้าตรงช่วงไหน */
    private fun elapsed(): String = "+${SystemClock.uptimeMillis() - t0}ms"

    /** เพิ่มบรรทัดในแถบวินิจฉัย เก็บเฉพาะบรรทัดล่าสุด และวาดซ้ำเป็นช่วง ไม่วาดทุกข้อความ */
    private fun diag(msg: String, problem: Boolean = false) {
        diagLines.add(msg)
        while (diagLines.size > DIAG_LINES) diagLines.removeAt(0)
        if (problem) {
            hadProblem = true
            collapsed = false
            ui.removeCallbacks(collapseTask)
        }
        scheduleRender()
    }

    private fun scheduleRender() {
        if (renderQueued) return
        renderQueued = true
        ui.postDelayed(renderTask, RENDER_MS)
    }

    /** กำลังโหลดแสดง % พอโหลดเสร็จและไม่มีปัญหาจะพับเหลือบรรทัดเดียว แตะเพื่อกางได้ */
    private fun renderDiag() {
        val tv = diagView ?: return
        val header = when {
            collapsed -> "NINO โหลดเสร็จ ▸ แตะเพื่อดู LOG"
            progress in 0..99 -> "NINO โหลด $progress%"
            else -> "NINO diag"
        }
        tv.text = if (collapsed) header else header + "\n" + diagLines.joinToString("\n")
    }

    /** เต็มจอ: ให้เนื้อหาใช้พื้นที่เต็มหน้าจอแล้วซ่อนแถบระบบ */
    private fun hideSystemBars() {
        WindowInsetsControllerCompat(window, window.decorView).apply {
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            hide(WindowInsetsCompat.Type.systemBars())
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }


    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        t0 = SystemClock.uptimeMillis()
        WindowCompat.setDecorFitsSystemWindows(window, false)
        hideSystemBars()
        loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val diagText = TextView(this).apply {
            setTextColor(Color.WHITE)
            setBackgroundColor(0xAA000000.toInt())
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            setPadding(16, 8, 16, 8)
            isClickable = true
            isFocusable = false
            setOnClickListener {
                ui.removeCallbacks(collapseTask)
                collapsed = !collapsed
                renderDiag()
            }
        }
        diagView = diagText
        val root = FrameLayout(this)
        root.addView(
            diagText,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM)
        )
        homeRoot = root
        setContentView(root)
        attachHomeWebView()
        diag("HomeActivity เริ่ม \${elapsed()}")
    }

    /** Create or replace only the Home WebView; the Activity and native Terminal Agent sessions remain alive. */
    private fun attachHomeWebView() {
        val root = homeRoot ?: return
        if (isFinishing || isDestroyed) return
        val view = WebView(this)
        view.settings.javaScriptEnabled = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        // localStorage ใช้เก็บการตั้งค่าของหน้าโฮม (วอลเปเปอร์ คอลัมน์ ขนาดไอคอน)
        view.settings.domStorageEnabled = true
        view.addJavascriptInterface(HomeBridge(), "NinoHome")
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(view, "NinoHomeEvents", setOf(MainActivity.ORIGIN)) { _, message, sourceOrigin, isMainFrame, replyProxy ->
                if (isMainFrame && sourceOrigin.toString() == MainActivity.ORIGIN && message.data == "ready") {
                    homeLlmReplyProxy = replyProxy
                }
            }
        } else {
            diag("WebMessageListener ไม่รองรับ — ปิดการส่งเหตุการณ์ LLM", problem = true)
        }
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean =
                request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN

            override fun onPageStarted(v: WebView, url: String?, favicon: Bitmap?) {
                homeLlmReplyProxy = null
                hadProblem = false
                collapsed = false
                progress = 0
                ui.removeCallbacks(collapseTask)
                diag("เริ่มโหลด \${elapsed()}")
            }

            override fun onPageFinished(v: WebView, url: String?) {
                diag("โหลดเสร็จ \${elapsed()}")
                v.evaluateJavascript("(typeof window.ninoHomeGrid) + ' ' + document.readyState") { r ->
                    diag("JS: $r \${elapsed()}")
                    if (!hadProblem && r.contains("complete")) {
                        progress = 100
                        ui.removeCallbacks(collapseTask)
                        ui.postDelayed(collapseTask, COLLAPSE_MS)
                        scheduleRender()
                        restoreTerminalSession(v)
                    }
                }
            }

            override fun onReceivedError(v: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) diag("โหลดไม่ได้ code=\${error.errorCode} \${error.description}", problem = true)
            }

            override fun onReceivedHttpError(v: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                if (request.isForMainFrame) diag("HTTP \${response.statusCode} \${request.url}", problem = true)
            }

            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                homeLlmReplyProxy = null
                diag("เรนเดอร์หยุด didCrash=\${detail.didCrash()} — กำลังกู้คืนหน้าโฮม", problem = true)
                val now = SystemClock.elapsedRealtime()
                renderDeaths.add(now)
                renderDeaths.removeAll { now - it > 60_000L }
                if (renderDeaths.size <= 3) {
                    ui.post { recoverHomeWebView(v) }
                } else {
                    ui.post {
                        disposeDeadHomeWebView(v)
                        diag("WebView หยุดซ้ำหลายครั้ง กรุณาอัปเดต Android System WebView", problem = true)
                    }
                }
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(v: WebView, newProgress: Int) {
                progress = newProgress
                scheduleRender()
            }

            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) diag(problem = true, msg = "js error: \${m.message()}".take(160))
                return true
            }
        }
        root.addView(
            view, 0,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        )
        web = view
        view.loadUrl(URL)
    }

    /** Android requires a dead renderer's WebView to be detached and destroyed, not reused. */
    private fun disposeDeadHomeWebView(dead: WebView) {
        if (web === dead) web = null
        try {
            homeRoot?.removeView(dead)
            dead.stopLoading()
            dead.removeJavascriptInterface("NinoHome")
            dead.destroy()
        } catch (_: Throwable) {
        }
    }

    private fun recoverHomeWebView(dead: WebView) {
        if (isFinishing || isDestroyed) {
            disposeDeadHomeWebView(dead)
            return
        }
        disposeDeadHomeWebView(dead)
        attachHomeWebView()
    }

    /** Rebind the existing native shell session after the renderer has been replaced. */
    private fun restoreTerminalSession(target: WebView) {
        val sid = activeTerminalSessionId ?: return
        if (!terminalSessions.containsKey(sid)) return
        target.evaluateJavascript("window.ninoHomeTerminalOpened(\${JSONObject.quote(sid)})", null)
        val output = synchronized(terminalOutputLock) { terminalOutput.toString() }
        if (output.isNotEmpty()) {
            target.evaluateJavascript("window.ninoHomeTerminalOutput(\${JSONObject.quote(output)})", null)
        }
    }

    /** กลับมาที่หน้าโฮมหลังเปิดแอปอื่น: อ่านรายการแอปใหม่ (แอปที่เพิ่งติดตั้งจะขึ้นในลิ้นชัก) */
    override fun onPause() {
        web?.evaluateJavascript("window.dispatchEvent(new Event('nino:background'))", null)
        web?.onPause()
        web?.pauseTimers()
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        web?.resumeTimers()
        web?.onResume()
        web?.evaluateJavascript("window.dispatchEvent(new Event('nino:foreground'))", null)
        diag("onResume ${elapsed()}")
        web?.evaluateJavascript(
            "(function(){try{window.ninoHomeGrid&&window.ninoHomeGrid.refresh&&window.ninoHomeGrid.refresh();}catch(e){}})();",
            null
        )
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        diag("memory trim level=$level")
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            web?.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('nino:memory-pressure',{detail:{level:$level}}))",
                null
            )
        }
    }

    override fun onDestroy() {
        terminalDestroyed = true
        terminalSessions.values.forEach { it.kill() }
        terminalSessions.clear()
        cancelHomeLlmJobs()
        try {
            // NinoApp owns the shared LLM; do not unload it from an Activity destruction callback.
            llmExecutor.shutdown()
        } catch (_: Exception) { }
        ui.removeCallbacksAndMessages(null)
        diagView = null
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
