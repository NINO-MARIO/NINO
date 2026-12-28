package app.nino

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader

/**
 * แอปตั้งค่า NINO (H2c): แอปจริงที่เปิดจากลิ้นชักแอปหรือจากหน้าโฮม
 * รายการ: วอลเปเปอร์ (รวมรูปของฉันที่เลือกจากเครื่อง) จำนวนคอลัมน์และขนาดไอคอนของหน้าโฮม ข้อมูลการเชื่อมต่อและข้อมูลเครื่อง
 * ไม่มีเครือข่าย ไม่มีคีย์หรือข้อมูลของแชท
 */
class SettingsActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/settings/index.html"
        const val REQ_FILE = 8
    }

    private var web: WebView? = null
    private var chooser: ValueCallback<Array<Uri>>? = null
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
        // ช่องเลือกรูปจาก <input type=file accept=image/*> ในหน้าตั้งค่า (วอลเปเปอร์ของฉัน)
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                v: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: WebChromeClient.FileChooserParams
            ): Boolean {
                chooser?.onReceiveValue(null)
                chooser = callback
                val i = Intent(Intent.ACTION_GET_CONTENT)
                i.addCategory(Intent.CATEGORY_OPENABLE)
                i.type = "image/*"
                return try {
                    startActivityForResult(Intent.createChooser(i, null), REQ_FILE)
                    true
                } catch (e: Exception) {
                    chooser = null
                    false
                }
            }
        }
        setContentView(view)
        web = view
        view.loadUrl(URL)
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE) {
            chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            chooser = null
            return
        }
        super.onActivityResult(requestCode, resultCode, data)
    }

    override fun onDestroy() {
        chooser?.onReceiveValue(null)
        chooser = null
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
