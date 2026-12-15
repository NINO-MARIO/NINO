package app.nino

import android.app.Activity
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Bundle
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
    }

    private var web: WebView? = null
    private var diagView: TextView? = null
    private val diagLines = ArrayList<String>()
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
    }

    /** เพิ่มบรรทัดในแถบวินิจฉัย เก็บเฉพาะบรรทัดล่าสุด */
    private fun diag(msg: String) {
        runOnUiThread {
            diagLines.add(msg)
            while (diagLines.size > DIAG_LINES) diagLines.removeAt(0)
            diagView?.text = "NINO diag\n" + diagLines.joinToString("\n")
        }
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
                diag("เริ่มโหลด ${url ?: ""}")
            }

            override fun onPageFinished(v: WebView, url: String?) {
                diag("โหลดเสร็จ ${url ?: ""}")
                v.evaluateJavascript("(typeof window.ninoHomeGrid) + ' ' + document.readyState") { r ->
                    diag("JS: $r")
                }
            }

            override fun onReceivedError(v: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) diag("โหลดไม่ได้ code=${error.errorCode} ${error.description}")
            }

            override fun onReceivedHttpError(v: WebView, request: WebResourceRequest, response: WebResourceResponse) {
                diag("HTTP ${response.statusCode} ${request.url}")
            }

            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                diag("เรนเดอร์หยุด didCrash=${detail.didCrash()}")
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                if (m.messageLevel() == ConsoleMessage.MessageLevel.ERROR) diag("js error: ${m.message()}".take(160))
                return true
            }
        }

        val diagText = TextView(this).apply {
            setTextColor(Color.WHITE)
            setBackgroundColor(0xAA000000.toInt())
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11f)
            setPadding(16, 8, 16, 8)
            isClickable = false
            isFocusable = false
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
        diag("HomeActivity เริ่ม")
        view.loadUrl(URL)
    }

    /** กลับมาที่หน้าโฮมหลังเปิดแอปอื่น: อ่านรายการแอปใหม่ (แอปที่เพิ่งติดตั้งจะขึ้นในลิ้นชัก) */
    override fun onResume() {
        super.onResume()
        diag("onResume")
        web?.evaluateJavascript(
            "(function(){try{window.ninoHomeGrid&&window.ninoHomeGrid.refresh&&window.ninoHomeGrid.refresh();}catch(e){}})();",
            null
        )
    }

    override fun onDestroy() {
        diagView = null
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
