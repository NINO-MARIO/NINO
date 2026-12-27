package app.nino

import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/** Standalone NDS launcher sharing the existing ROM and save-data origin with NINO. */
class NdsActivity : Activity() {
    companion object {
        const val URL = "https://appassets.androidplatform.net/app/games/nds/index.html"
        private const val REQ_FILE = 71
        private const val REQ_SAVE = 72
        private const val MAX_SAVE_BYTES = 16 * 1024 * 1024
        private const val MAX_RENDER_RETRIES = 2
    }

    private lateinit var root: FrameLayout
    private lateinit var loader: WebViewAssetLoader
    private var web: WebView? = null
    private var customView: View? = null
    private var customCallback: WebChromeClient.CustomViewCallback? = null
    private var chooser: ValueCallback<Array<Uri>>? = null
    private var pendingSaveId: String? = null
    private var pendingSaveBytes: ByteArray? = null
    private var savedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
    private val renderDeaths = ArrayList<Long>()

    inner class NdsBridge {
        @JavascriptInterface
        fun saveFile(requestId: String, name: String, mime: String, dataBase64: String) {
            val id = requestId.takeIf { it.matches(Regex("^[A-Za-z0-9_-]{1,64}$")) } ?: return
            val maxEncoded = ((MAX_SAVE_BYTES + 2) / 3) * 4 + 8
            if (dataBase64.length > maxEncoded) {
                resolveSave(id, false, "ไฟล์ใหญ่เกินไปสำหรับบันทึกในแอป")
                return
            }
            val bytes = try { Base64.decode(dataBase64, Base64.DEFAULT) }
            catch (_: IllegalArgumentException) {
                resolveSave(id, false, "แปลงไฟล์สำหรับบันทึกไม่สำเร็จ")
                return
            }
            if (bytes.size > MAX_SAVE_BYTES) {
                resolveSave(id, false, "ไฟล์ใหญ่เกินไปสำหรับบันทึกในแอป")
                return
            }
            val safeName = name.substringAfterLast('/').replace(Regex("[^A-Za-z0-9._-]"), "_").take(100)
                .ifBlank { "NINO-NDS-export.bin" }
            val safeMime = mime.takeIf { it.matches(Regex("^[A-Za-z0-9.+/-]{1,128}$")) }
                ?: "application/octet-stream"
            runOnUiThread {
                if (pendingSaveBytes != null) {
                    resolveSave(id, false, "กำลังบันทึกไฟล์อื่นอยู่")
                    return@runOnUiThread
                }
                pendingSaveId = id
                pendingSaveBytes = bytes
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType(safeMime)
                    .putExtra(Intent.EXTRA_TITLE, safeName)
                try {
                    startActivityForResult(intent, REQ_SAVE)
                } catch (_: Exception) {
                    pendingSaveId = null
                    pendingSaveBytes = null
                    resolveSave(id, false, "เปิดหน้าบันทึกไฟล์ไม่ได้")
                }
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        hideSystemBars()
        loader = WebViewAssetLoader.Builder()
            .addPathHandler("/app/", LiveBundleHandler(this, NinoApp.instance.store))
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        root = FrameLayout(this).apply { setBackgroundColor(0xFF050B14.toInt()) }
        setContentView(root)
        createWebView()
    }

    private fun createWebView() {
        val view = WebView(this)
        WebView.setWebContentsDebuggingEnabled(AppTrust.isDebuggable(this))
        view.setBackgroundColor(0xFF050B14.toInt())
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
            setGeolocationEnabled(false)
            safeBrowsingEnabled = true
            mediaPlaybackRequiresUserGesture = false
            setSupportZoom(false)
        }
        view.addJavascriptInterface(NdsBridge(), "NinoNds")
        view.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(v: WebView, request: WebResourceRequest): WebResourceResponse? =
                loader.shouldInterceptRequest(request.url)

            override fun shouldOverrideUrlLoading(v: WebView, request: WebResourceRequest): Boolean {
                val u = request.url
                if (u.scheme == "nino" && u.host == "home") {
                    finish()
                    return true
                }
                return !(u.scheme.equals("https", ignoreCase = true) &&
                    u.host.equals("appassets.androidplatform.net", ignoreCase = true) &&
                    (u.port == -1 || u.port == 443) && u.userInfo == null)
            }

            override fun onPageFinished(v: WebView, url: String?) {
                super.onPageFinished(v, url)
                installSaveBridge(v)
            }

            override fun onRenderProcessGone(v: WebView, detail: RenderProcessGoneDetail): Boolean {
                if (web === v) web = null
                root.removeView(v)
                try { v.destroy() } catch (_: Throwable) { }
                val now = System.currentTimeMillis()
                renderDeaths.removeAll { now - it > 60_000L }
                renderDeaths.add(now)
                if (renderDeaths.size <= MAX_RENDER_RETRIES && !isFinishing) createWebView() else finish()
                return true
            }
        }
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowCustomView(view: View, callback: WebChromeClient.CustomViewCallback) {
                if (customView != null) {
                    callback.onCustomViewHidden()
                    return
                }
                customView = view
                customCallback = callback
                savedOrientation = requestedOrientation
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                view.setBackgroundColor(0xFF000000.toInt())
                root.addView(view, FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
                ))
                web?.visibility = View.GONE
                hideSystemBars()
            }
            override fun onHideCustomView() { exitCustomView() }
            override fun onShowFileChooser(v: WebView, callback: ValueCallback<Array<Uri>>, params: WebChromeClient.FileChooserParams): Boolean {
                chooser?.onReceiveValue(null)
                chooser = callback
                val intent = Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*")
                if (params.mode == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                }
                val types = params.acceptTypes?.filter { it.contains('/') }
                if (!types.isNullOrEmpty()) intent.putExtra(Intent.EXTRA_MIME_TYPES, types.toTypedArray())
                return try {
                    startActivityForResult(intent, REQ_FILE)
                    true
                } catch (_: Exception) {
                    chooser = null
                    false
                }
            }
        }
        root.addView(view, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT
        ))
        web = view
        view.loadUrl(URL)
    }

    private fun installSaveBridge(target: WebView) {
        val script = """
            (function(){
              if(window.ninoNative && window.ninoNative.__ndsDirect) return;
              var seq=0, pending=Object.create(null);
              window.__ndsSaveResult=function(id,result){
                var done=pending[id]; if(!done)return;
                delete pending[id]; done(result||{saved:false,error:'ไม่สำเร็จ'});
              };
              window.ninoNative={
                bridge:4,__ndsDirect:true,
                call:function(method,payload){
                  if(method!=='saveFile') return Promise.resolve({saved:false,error:'Unsupported operation'});
                  return new Promise(function(resolve){
                    var id='nds-save-'+Date.now()+'-'+(++seq);
                    pending[id]=resolve;
                    try {
                      window.NinoNds.saveFile(id,String(payload.name||'NINO-NDS-export.bin'),
                        String(payload.mime||'application/octet-stream'),String(payload.data||''));
                    } catch(e) {
                      delete pending[id]; resolve({saved:false,error:'เปิดการบันทึกไม่ได้'});
                    }
                  });
                }
              };
            })();
        """.trimIndent()
        target.evaluateJavascript(script, null)
    }

    private fun resolveSave(id: String, saved: Boolean, error: String = "") {
        val result = JSONObject().put("saved", saved)
        if (error.isNotEmpty()) result.put("error", error)
        runOnUiThread {
            web?.evaluateJavascript(
                "window.__ndsSaveResult&&window.__ndsSaveResult(${JSONObject.quote(id)},$result)",
                null
            )
        }
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_FILE) {
            chooser?.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(resultCode, data))
            chooser = null
            return
        }
        if (requestCode != REQ_SAVE) return
        val id = pendingSaveId
        val bytes = pendingSaveBytes
        pendingSaveId = null
        pendingSaveBytes = null
        if (id == null || bytes == null) return
        val uri = if (resultCode == RESULT_OK) data?.data else null
        if (uri == null) {
            resolveSave(id, false, "ยกเลิกการบันทึก")
            return
        }
        Thread {
            val error = try {
                val output = contentResolver.openOutputStream(uri)
                    ?: throw IllegalStateException("เปิดไฟล์ปลายทางไม่ได้")
                output.use { it.write(bytes) }
                ""
            } catch (e: Exception) { e.message ?: "บันทึกไฟล์ไม่สำเร็จ" }
            resolveSave(id, error.isEmpty(), error)
        }.apply { isDaemon = true; name = "nino-nds-export"; start() }
    }

    private fun exitCustomView() {
        val view = customView ?: return
        customView = null
        root.removeView(view)
        customCallback?.onCustomViewHidden()
        customCallback = null
        web?.visibility = View.VISIBLE
        requestedOrientation = savedOrientation
        hideSystemBars()
    }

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
        hideSystemBars()
    }

    @Suppress("DEPRECATION")
    override fun onBackPressed() {
        if (customView != null) {
            exitCustomView()
            return
        }
        val target = web
        if (target == null) { finish(); return }
        target.evaluateJavascript(
            "(function(){try{return !!(window.ndsBack&&window.ndsBack());}catch(e){return false;}})()"
        ) { handled -> if (handled != "true" && !isFinishing) finish() }
    }

    override fun onDestroy() {
        chooser?.onReceiveValue(null)
        chooser = null
        if (customView != null) exitCustomView()
        web?.destroy()
        web = null
        super.onDestroy()
    }
}
