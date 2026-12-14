package app.nino

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * หน้าโฮมของ NINO (H2a): หน้าจอเริ่มต้นของเครื่องเมื่อผู้ใช้เลือก NINO เป็นหน้าแรก
 * หน้านี้เป็นไฟล์ในแอปเอง (assets/home) ไม่ขึ้นกับชุดอัปเดตเว็บ OTA
 * ไม่มีการเรียกเครือข่าย: โหลดได้แค่ origin ของแอป ลิงก์ภายนอกถูกปิดกั้น
 */
class HomeActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/home/index.html"
    }

    private var web: WebView? = null
    private lateinit var loader: WebViewAssetLoader

    /** สะพานเดียวที่หน้าโฮมมี: เปิดแชท NINO เท่านั้น ไม่มีความสามารถอื่น */
    inner class HomeBridge {
        @JavascriptInterface
        fun openNino() {
            runOnUiThread {
                startActivity(Intent(this@HomeActivity, MainActivity::class.java))
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val view = WebView(this)
        view.settings.javaScriptEnabled = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        // localStorage ใช้เก็บแค่วอลเปเปอร์ที่เลือก (H2b) ของหน้าโฮมเอง ไม่มีข้อมูลของแชท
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

    override fun onDestroy() {
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
