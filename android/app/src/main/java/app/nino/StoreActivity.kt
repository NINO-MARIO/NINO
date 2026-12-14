package app.nino

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject
import java.io.File

/**
 * ร้านแอป NINO (H2d): แอปจริง แสดงแอปที่ติดตั้งแล้วและติดตั้งแอปจากไฟล์ .apk ที่ผู้ใช้เลือกเอง
 * การติดตั้งยังต้องให้ผู้ใช้ยืนยันทุกครั้งผ่านตัวติดตั้งของระบบ ไม่มีการติดตั้งเงียบ
 * ไม่มีรายการแอปจากเครือข่าย และไม่ดาวน์โหลดอะไรเอง
 */
class StoreActivity : Activity() {

    companion object {
        const val URL = "${MainActivity.ORIGIN}/assets/store/index.html"
        const val REQ_APK = 21
        /** ขนาดไฟล์ .apk สูงสุดที่รับ (ตัวอย่างแอปส่วนใหญ่ไม่เกินนี้) */
        const val MAX_APK_BYTES = 400L * 1024 * 1024
    }

    private var web: WebView? = null
    private lateinit var loader: WebViewAssetLoader
    private lateinit var apk: ApkUpdater

    inner class StoreBridge {
        @JavascriptInterface
        fun listApps(): String = AppInfo.launchableJson(this@StoreActivity)

        @JavascriptInterface
        fun launchApp(pkg: String) {
            runOnUiThread { AppInfo.launch(this@StoreActivity, pkg) }
        }

        /** ปิดร้านแอปและกลับไปหน้าโฮม */
        @JavascriptInterface
        fun close() {
            runOnUiThread { finish() }
        }

        /** เปิดตัวเลือกไฟล์ของระบบให้เลือก .apk */
        @JavascriptInterface
        fun pickApk() {
            runOnUiThread {
                val i = Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/vnd.android.package-archive")
                startActivityForResult(i, REQ_APK)
            }
        }

        /** เปิดหน้าตั้งค่าให้อนุญาตการติดตั้งจากแอปนี้ (ใช้เมื่อระบบยังไม่อนุญาต) */
        @JavascriptInterface
        fun openInstallPermission() {
            runOnUiThread {
                startActivity(
                    Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))
                )
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        loader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        apk = ApkUpdater(this, NinoApp.instance.log)
        apk.register()

        val view = WebView(this)
        view.settings.javaScriptEnabled = true
        view.settings.allowFileAccess = false
        view.settings.allowContentAccess = false
        view.settings.domStorageEnabled = true
        view.addJavascriptInterface(StoreBridge(), "NinoStore")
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

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != REQ_APK) return
        val uri = if (resultCode == RESULT_OK) data?.data else null
        if (uri == null) {
            status("ยังไม่ได้เลือกไฟล์")
            return
        }
        Thread { importAndInstall(uri) }.start()
    }

    /** คัดลอกไฟล์ที่เลือกเข้าที่เก็บของแอป ตรวจว่าเป็น APK จริง แล้วส่งให้ตัวติดตั้งของระบบ */
    private fun importAndInstall(uri: Uri) {
        try {
            val target = File(cacheDir, "store-incoming.apk")
            var copied = 0L
            contentResolver.openInputStream(uri)?.use { input ->
                target.outputStream().use { out ->
                    val buf = ByteArray(64 * 1024)
                    while (true) {
                        val n = input.read(buf)
                        if (n <= 0) break
                        copied += n
                        if (copied > MAX_APK_BYTES) throw IllegalStateException("ไฟล์ใหญ่เกิน 400 MB")
                        out.write(buf, 0, n)
                    }
                }
            } ?: throw IllegalStateException("เปิดไฟล์ไม่ได้")

            val info = packageManager.getPackageArchiveInfo(target.absolutePath, 0)
                ?: throw IllegalStateException("ไฟล์นี้ไม่ใช่ APK ที่ใช้ได้")
            if (info.packageName == packageName) throw IllegalStateException("ไม่ติดตั้งทับ NINO จากร้านแอป")

            if (Build.VERSION.SDK_INT >= 26 && !packageManager.canRequestPackageInstalls()) {
                status("ต้องอนุญาต \"ติดตั้งแอปที่ไม่รู้จัก\" ให้ NINO ก่อน")
                runOnUiThread { startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:$packageName"))) }
                return
            }
            apk.install(target)
            status("ส่ง ${info.packageName} ให้ตัวติดตั้งแล้ว กรุณายืนยันในหน้าจอของระบบ")
        } catch (e: Exception) {
            status("ติดตั้งไม่สำเร็จ: ${e.message ?: "ไม่ทราบสาเหตุ"}")
        }
    }

    /** ส่งข้อความสถานะไปแสดงในหน้าร้านแอป */
    private fun status(text: String) {
        runOnUiThread {
            web?.evaluateJavascript(
                "(function(){try{window.ninoStore&&window.ninoStore.status(${JSONObject.quote(text)});}catch(e){}})();",
                null
            )
        }
    }

    override fun onDestroy() {
        apk.unregister()
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
