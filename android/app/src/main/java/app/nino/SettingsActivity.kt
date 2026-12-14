package app.nino

import android.app.Activity
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * แอปตั้งค่า NINO (H2c): แอปจริงที่เปิดจากลิ้นชักแอปหรือจากหน้าโฮม
 * รายการ: วอลเปเปอร์ จำนวนคอลัมน์และขนาดไอคอนของหน้าโฮม ข้อมูลการเชื่อมต่อและข้อมูลเครื่อง
 * ไม่มีเครือข่าย ไม่มีคีย์หรือข้อมูลของแชท
 */
class SettingsActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/settings/index.html"
    }

    private var web: WebView? = null
    private lateinit var loader: WebViewAssetLoader

    inner class SettingsBridge {
        /** ข้อมูลรุ่นเครื่อง เวอร์ชัน Android เวอร์ชัน NINO และเวอร์ชันสะพาน */
        @JavascriptInterface
        fun deviceInfo(): String = AppInfo.deviceJson(this@SettingsActivity)

        /** ปิดหน้าตั้งค่าและกลับไปหน้าโฮม */
        @JavascriptInterface
        fun close() {
            runOnUiThread { finish() }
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
        view.settings.domStorageEnabled = true
        view.addJavascriptInterface(SettingsBridge(), "NinoSettings")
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
