package app.nino

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader

/**
 * หน้าโฮมของ NINO (H2a-H3): หน้าจอเริ่มต้นของเครื่องเมื่อผู้ใช้เลือก NINO เป็นหน้าแรก
 * H3: เต็มจอ ซ่อนแถบสถานะและแถบนำทางของเครื่อง (ปัดขอบจอเพื่อให้แถบโผล่ชั่วคราวเท่านั้น)
 * หน้านี้เป็นไฟล์ในแอปเอง (assets/home) ไม่ขึ้นกับชุดอัปเดตเว็บ OTA
 * ไม่มีการเรียกเครือข่าย: โหลดได้แค่ origin ของแอป ลิงก์ภายนอกถูกปิดกั้น
 */
class HomeActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/home/index.html"
    }

    private var web: WebView? = null
    private lateinit var loader: WebViewAssetLoader

    /** สะพานของหน้าโฮม: เปิดแอปของ NINO และแอปที่ติดตั้งแล้ว อ่านรายการแอปและข้อมูลเครื่อง */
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
        // localStorage ใช้เก็บการตั้งค่าของหน้าโฮม (วอลเปเปอร์ คอลัมน์ ขนาดไอคอน) ร่วมกับแอปตั้งค่า ไม่มีข้อมูลของแชท
        view.settings.domStorageEnabled = true
        view.addJavascriptInterface(HomeBridge(), "NinoHome")
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean =
                request.url.host != WebViewAssetLoader.DEFAULT_DOMAIN
        }
        setContentView(view)
        web = view
        view.loadUrl(URL)
    }

    /** กลับมาที่หน้าโฮมหลังเปิดแอปอื่น: อ่านรายการแอปใหม่ (แอปที่เพิ่งติดตั้งจากร้านจะขึ้นทันที) */
    override fun onResume() {
        super.onResume()
        web?.evaluateJavascript(
            "(function(){try{window.ninoHomeGrid&&window.ninoHomeGrid.refresh&&window.ninoHomeGrid.refresh();}catch(e){}})();",
            null
        )
    }

    override fun onDestroy() {
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
