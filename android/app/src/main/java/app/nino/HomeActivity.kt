package app.nino

import android.app.Activity
import android.app.AlertDialog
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
import androidx.webkit.WebViewAssetLoader
import app.nino.core.Shell
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap

/**
 * หน้าโฮมของ NINO (H2a-H3): หน้าจอเริ่มต้นของเครื่องเมื่อผู้ใช้เลือก NINO เป็นหน้าเริ่มต้น
 * H3: เต็มจอ ซ่อนแถบสถานะและแถบนำทางของเครื่อง (ปัดขอบจอเพื่อให้แถบกลับมาชั่วคราว)
 * หน้านี้เป็นไฟล์ในแอปเอง (assets/home) ไม่ขึ้นกับชุดอัปเดตเว็บ OTA
 * ไม่มีการเรียกเครือข่าย: โหลดได้แค่ origin ของแอป ลิงก์ภายนอกถูกปิดกั้น
 * ข้อความวินิจฉัย (diag): แถบเล็กที่มุมล่าง แสดงสถานะการโหลดและข้อผิดพลาดของหน้าโฮม ชั่วคราวเพื่อหาสาเหตุ
 */
class HomeActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/home/index.html"
        private const val DIAG_LINES = 8
        private const val RENDER_MS = 200L
        private const val COLLAPSE_MS = 1000L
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
    private val renderTask = Runnable { renderQueued = false; renderDiag() }
    private val collapseTask = Runnable { collapsed = true; scheduleRender() }
    private lateinit var loader: WebViewAssetLoader

    /** สะพานของหน้าโฮม: เปิดแอปของ NINO และแอปที่ติดตั้งแล้ว อ่านรายการแอป และเปิดแอปตั้งค่า/ร้านแอป */
    inner class HomeBridge {
        @JavascriptInterface
        fun openNino() {
            runOnUiThread {
                startActivity(
                    Intent(this@HomeActivity, MainActivity::class.java)
                        .putExtra(MainActivity.EXTRA_SKIP_INTRO, true)
                )
            }
        }

        @JavascriptInterface
        fun openAgent(mode: String) {
            val safeMode = if (mode == "terminal") "terminal" else "code"
            runOnUiThread {
                startActivity(
                    Intent(this@HomeActivity, MainActivity::class.java)
                        .putExtra(MainActivity.EXTRA_SKIP_INTRO, true)
                        .putExtra(MainActivity.EXTRA_AGENT_MODE, safeMode)
                )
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
            runOnUiThread { AppInfo.launch(this@HomeActivity, pkg) }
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
            s?.kill()
        }

        private fun openTerminalSession() {
            if (terminalDestroyed) {
                ui.post { terminalCallback("ninoHomeTerminalOpened", "''") }
                return
            }
            Thread {
                try {
                    val s = NinoApp.instance.shell.open(object : Shell.Sink {
                        override fun onOutput(sid: String, data: String) {
                            terminalText(data)
                        }
                        override fun onExit(sid: String, code: Int) {
                            terminalSessions.remove(sid)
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

        val view = WebView(this)
        view.settings.javaScriptEnabled = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        // localStorage ใช้เก็บการตั้งค่าของหน้าโฮม (วอลเปเปอร์ คอลัมน์ ขนาดไอคอน)
        view.settings.domStorageEnabled = true
        view.addJavascriptInterface(HomeBridge(), "NinoHome")
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean =
                request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN

            override fun onPageStarted(v: WebView, url: String?, favicon: Bitmap?) {
                hadProblem = false
                collapsed = false
                progress = 0
                ui.removeCallbacks(collapseTask)
                diag("เริ่มโหลด ${elapsed()}")
            }

            override fun onPageFinished(v: WebView, url: String?) {
                diag("โหลดเสร็จ ${elapsed()}")
                v.evaluateJavascript("(typeof window.ninoHomeGrid) + ' ' + document.readyState") { r ->
                    diag("JS: $r ${elapsed()}")
                    if (!hadProblem && r.contains("complete")) {
                        progress = 100
                        ui.removeCallbacks(collapseTask)
                        ui.postDelayed(collapseTask, COLLAPSE_MS)
                        scheduleRender()
                    }
                }
            }

            override fun onReceivedError(v: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) diag("โหลดไม่ได้ code=${error.errorCode} ${error.description}", problem = true)
            }

            override fun onReceivedHttpError(v: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                diag("HTTP ${response.statusCode} ${request.url}", problem = true)
            }

            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                diag("เรนเดอร์หยุด didCrash=${detail.didCrash()}", problem = true)
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onProgressChanged(v: WebView, newProgress: Int) {
                progress = newProgress
                scheduleRender()
            }

            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) diag(problem = true, msg = "js error: ${m.message()}".take(160))
                return true
            }
        }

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
            view,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT)
        )
        root.addView(
            diagText,
            FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM)
        )
        setContentView(root)
        web = view
        diag("HomeActivity เริ่ม ${elapsed()}")
        view.loadUrl(URL)
    }

    /** กลับมาที่หน้าโฮมหลังเปิดแอปอื่น: อ่านรายการแอปใหม่ (แอปที่เพิ่งติดตั้งจะขึ้นในลิ้นชัก) */
    override fun onResume() {
        super.onResume()
        diag("onResume ${elapsed()}")
        web?.evaluateJavascript(
            "(function(){try{window.ninoHomeGrid&&window.ninoHomeGrid.refresh&&window.ninoHomeGrid.refresh();}catch(e){}})();",
            null
        )
    }

    override fun onDestroy() {
        terminalDestroyed = true
        terminalSessions.values.forEach { it.kill() }
        terminalSessions.clear()
        ui.removeCallbacksAndMessages(null)
        diagView = null
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
