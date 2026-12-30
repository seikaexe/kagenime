package com.kagenime.app

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.os.Build
import android.os.Bundle
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class MainActivity : TauriActivity() {
    private val translator = ReaderTranslation()
    private val ads by lazy { EpisodeAds(this) }
    private val google = DeviceGoogle(this)
    private val account by lazy { KagenimeAccount(this, google) }
    private var imageRequest: NativeModule.PluginCall? = null
    private val chooseImage = registerForActivityResult(androidx.activity.result.contract.ActivityResultContracts.GetContent()) { uri ->
        val call = imageRequest
        imageRequest = null
        if (call != null && uri == null) call.resolve()
        if (call != null && uri != null) Thread {
            try {
                require(uri.scheme == "content")
                val mime = contentResolver.getType(uri)
                require(mime in listOf("image/jpeg","image/png","image/webp"))
                val output = java.io.ByteArrayOutputStream()
                requireNotNull(contentResolver.openInputStream(uri)).use { stream ->
                    val buffer = ByteArray(16384)
                    while (true) {
                        val size = stream.read(buffer)
                        if (size <= 0) break
                        require(output.size() + size <= 8 * 1024 * 1024)
                        output.write(buffer, 0, size)
                    }
                }
                val text = android.util.Base64.encodeToString(output.toByteArray(), android.util.Base64.NO_WRAP)
                call.resolve(JSONObject().put("image","data:$mime;base64,$text"))
            } catch (_: Exception) {
                call.reject("Pilih JPG, PNG atau WebP maksimal 8 MB")
            }
        }.start()
    }
    private var view: WebView? = null
    private var legacy: WebView? = null
    private val downloads = NativeDownloadStoragePlugin()
    private val notifications = DownloadNotificationPlugin()
    private var pip = false
    private var ready = false
    private val network = object : ConnectivityManager.NetworkCallback() {
        override fun onCapabilitiesChanged(n: Network, caps: NetworkCapabilities) {
            connection(caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET))
        }
        override fun onLost(n: Network) {
            connection(getSystemService(ConnectivityManager::class.java).activeNetwork != null)
        }
    }
    private fun connection(online: Boolean) {
        runOnUiThread { view?.evaluateJavascript("window.dispatchEvent(new CustomEvent('kagenime-network-change',{detail:{online:$online}}))", null) }
    }
    override fun onCreate(state: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.BLACK)
        )
        // Resolve Android storage from the application context before Tauri starts.
        // Only app-specific directories are exposed to the local media protocol.
        val downloadBase = getExternalFilesDir(android.os.Environment.DIRECTORY_DOWNLOADS) ?: filesDir
        android.system.Os.setenv("KAGENIME_ANDROID_MEDIA", downloadBase.canonicalPath, true)
        super.onCreate(state)
        getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(network)
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (ready) view?.evaluateJavascript("window.dispatchEvent(new Event('kagenime-native-back'))", null)
                else moveTaskToBack(true)
            }
        })
    }
    private fun route(intent: Intent) {
        val id = intent.getStringExtra("downloadEntryId") ?: intent.getStringExtra("downloadAnimeId")
        val kind = when (intent.getStringExtra("downloadMediaType")) { "ln" -> "ln"; "manga" -> "manga"; else -> "anime" }
        val path = intent.getStringExtra("openRoute") ?: id?.let { "/$kind/details/" + android.net.Uri.encode(it) } ?: return
        if (!path.startsWith("/") || path.startsWith("//")) return
        val quoted = JSONObject.quote(path)
        view?.evaluateJavascript("window.__KAGENIME_PENDING_ROUTE__=$quoted;window.dispatchEvent(new CustomEvent('kagenime-native-navigate',{detail:{path:$quoted}}))", null)
        listOf("openRoute","downloadEntryId","downloadAnimeId").forEach { intent.removeExtra(it) }
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (ready) route(intent)
    }
    override fun onResume() {
        super.onResume()
        UpdateInstalledReceiver.dismissNotice(this)
    }
    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (pip && Build.VERSION.SDK_INT >= 26 && packageManager.hasSystemFeature("android.software.picture_in_picture")) {
            runCatching { enterPictureInPictureMode(PictureInPictureParams.Builder().build()) }
        }
    }
    private fun immersive(on: Boolean) {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (on) controller.hide(WindowInsetsCompat.Type.systemBars()) else controller.show(WindowInsetsCompat.Type.systemBars())
    }
    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        view = webView
        webView.settings.mediaPlaybackRequiresUserGesture = false
        downloads.attach(this)
        notifications.attach(this)
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(webView, "KagenimeAndroid", setOf("http://tauri.localhost","https://tauri.localhost")) { _, message, _, mainFrame, reply ->
            if (!mainFrame) return@addWebMessageListener
            val request = JSONObject(message.data ?: return@addWebMessageListener)
            val call = NativeModule.PluginCall(this, request, reply)
            downloads.connect(reply)
            notifications.connect(reply)
            try {
                when (request.getString("method")) {
                    "accountLogin", "accountLogout", "accountState", "accountProfile", "findUsers", "librarySave", "libraryRead", "social" ->
                        account.runAction(request.getString("method"), call)
                    "readerTranslate" -> translator.start(call)
                    "cancelTranslation" -> { translator.cancel(); call.resolve() }
                    "adInfo" -> ads.info(call)
                    "adShow" -> ads.show(call)
                    "adPrivacy" -> ads.privacy(call)
                    "adCancel" -> { ads.cancel(); call.resolve() }
                    "pickProfileImage" -> {
                        if (imageRequest != null) call.reject("Pemilih gambar sudah terbuka")
                        else {
                            imageRequest = call
                            try { chooseImage.launch("image/*") }
                            catch (e: Exception) { imageRequest = null; call.reject("Galeri tidak tersedia") }
                        }
                    }
                    "contactAdmin" -> {
                        val mail = Intent(Intent.ACTION_SENDTO, android.net.Uri.parse("mailto:kagenimeofficial@gmail.com"))
                        try { startActivity(mail.setPackage("com.google.android.gm")) }
                        catch (_: android.content.ActivityNotFoundException) { startActivity(mail.setPackage(null)) }
                        call.resolve()
                    }
                    "joinTelegram" -> {
                        startActivity(Intent(Intent.ACTION_VIEW, android.net.Uri.parse("https://t.me/kagenime")))
                        call.resolve()
                    }
                    "ready" -> { ads.prepare(); ready = true; route(intent); call.resolve() }
                    "setNavigationBarColor" -> {
                        val color = if (call.getBoolean("sheet", false)) Color.rgb(18, 19, 24) else Color.BLACK
                        @Suppress("DEPRECATION")
                        window.navigationBarColor = color
                        WindowCompat.getInsetsController(window, window.decorView).isAppearanceLightNavigationBars = false
                        call.resolve()
                    }
                    "minimize" -> { moveTaskToBack(true); call.resolve() }
                    "enter", "exit", "enterLandscape", "exitLandscape" -> {
                        val mode = request.getString("method")
                        val on = mode.startsWith("enter")
                        if (mode.endsWith("Landscape")) requestedOrientation = if (on) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
                        immersive(on)
                        call.resolve()
                    }
                    "setPictureInPictureEnabled" -> { pip = call.getBoolean("enabled",false); call.resolve() }
                    "catalog" -> downloads.catalog(call)
                    "download" -> downloads.download(call)
                    "writeText" -> downloads.writeText(call)
                    "delete" -> downloads.delete(call)
                    "setPaused" -> downloads.setPaused(call)
                    "cancel" -> downloads.cancel(call)
                    "downloadAndInstallApk" -> downloads.downloadAndInstallApk(call)
                    "show" -> notifications.show(call)
                    "update" -> notifications.update(call)
                    "complete" -> notifications.complete(call)
                    "fail" -> notifications.fail(call)
                    "notifyUpdate" -> notifications.notifyUpdate(call)
                    "legacyStart" -> {
                        legacy?.destroy()
                        legacy = WebView(this).apply {
                            settings.javaScriptEnabled = true
                            settings.domStorageEnabled = true
                            settings.blockNetworkLoads = true
                            settings.allowFileAccess = false
                            settings.allowContentAccess = false
                            WebViewCompat.addWebMessageListener(this, "LegacyWriter", setOf("http://localhost")) { _, chunk, _, top, _ ->
                                if (top) reply.postMessage(chunk.data ?: "")
                            }
                            val html = assets.open("legacy.html").bufferedReader().use { it.readText() }
                            loadDataWithBaseURL("http://localhost/", html, "text/html", "UTF-8", null)
                        }
                        call.resolve()
                    }
                    "legacyNext" -> { legacy?.evaluateJavascript("window.nextRecord()", null); call.resolve() }
                    "legacyEnd" -> { legacy?.destroy(); legacy = null; call.resolve() }
                    else -> call.reject("Unknown Android operation")
                }
            } catch (e: Exception) { call.reject(e.message) }
        }
    }
    override fun onDestroy() {
        getSystemService(ConnectivityManager::class.java).unregisterNetworkCallback(network)
        translator.close()
        ads.close()
        account.close()
        notifications.handleOnDestroy()
        downloads.handleOnDestroy()
        legacy?.destroy()
        view = null
        super.onDestroy()
    }
}
