package com.loopra.music

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.view.View
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var webAppInterface: WebAppInterface
    private lateinit var assetLoader: WebViewAssetLoader

    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var lastBackPressTime: Long = 0
    private val mainHandler = Handler(Looper.getMainLooper())

    private val requestPermissionsLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { permissions ->
        Log.d(TAG, "Permissions result: $permissions")
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == RESULT_OK) {
            val intent = result.data
            val uris = WebChromeClient.FileChooserParams.parseResult(result.resultCode, intent)
            fileChooserCallback?.onReceiveValue(uris)
        } else {
            fileChooserCallback?.onReceiveValue(null)
        }
        fileChooserCallback = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Enable Edge-to-Edge layout
        WindowCompat.setDecorFitsSystemWindows(window, false)

        setContentView(R.layout.activity_main)

        webView = findViewById(R.id.webView)

        setupInsets()
        requestRuntimePermissions()
        initWebView()
        setupBackHandler()

        handleDeepLink(intent)
    }

    private fun setupInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(findViewById(R.id.mainContainer)) { _, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            // Pass safe area insets to webView via padding or CSS variables if needed
            webView.setPadding(0, systemBars.top, 0, systemBars.bottom)
            insets
        }
    }

    private fun requestRuntimePermissions() {
        val permissionsToRequest = mutableListOf<String>()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                permissionsToRequest.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            permissionsToRequest.add(Manifest.permission.RECORD_AUDIO)
        }

        if (permissionsToRequest.isNotEmpty()) {
            requestPermissionsLauncher.launch(permissionsToRequest.toTypedArray())
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun initWebView() {
        webAppInterface = WebAppInterface(this, webView)

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain(ASSET_DOMAIN)
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val settings: WebSettings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = true
        settings.allowContentAccess = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT

        val defaultUserAgent = settings.userAgentString
        settings.userAgentString = "$defaultUserAgent LoopraNativeAndroid/${BuildConfig.VERSION_NAME}"

        webView.addJavascriptInterface(webAppInterface, "LoopraAndroid")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView?,
                request: WebResourceRequest?
            ): WebResourceResponse? {
                request?.url?.let { uri ->
                    // Serve local assets from assets/public/ when requesting asset domain
                    if (uri.host == ASSET_DOMAIN) {
                        return assetLoader.shouldInterceptRequest(uri)
                    }
                }
                return super.shouldInterceptRequest(view, request)
            }

            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val url = request?.url?.toString() ?: return false

                // Route non-Loopra third-party external domains to system browser
                if ((url.contains("github.com/login") || (!url.contains(ASSET_DOMAIN) && !url.contains("loopra1.vercel.app") && !url.contains("afterhours-zvic.onrender.com") && !url.contains("accounts.google.com") && url.startsWith("http")))) {
                    try {
                        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url))
                        startActivity(intent)
                        return true
                    } catch (e: Exception) {
                        Log.e(TAG, "Failed to launch external browser for $url: ${e.message}")
                    }
                }
                return false
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                // Inject native bridge readiness flag
                webView.evaluateJavascript("window.isLoopraNativeReady = true;", null)
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest?) {
                request?.grant(request.resources)
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback

                val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                    type = "*/*"
                }

                try {
                    fileChooserLauncher.launch(intent)
                    return true
                } catch (e: Exception) {
                    fileChooserCallback = null
                    return false
                }
            }
        }

        activeInstance = this

        // Default initial load: local asset index
        val targetUrl = "https://$ASSET_DOMAIN/index.html"
        webView.loadUrl(targetUrl)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleDeepLink(intent)
    }

    private fun handleDeepLink(intent: Intent?) {
        val uri = intent?.data ?: return
        Log.d(TAG, "Deep link received: $uri")

        val scheme = uri.scheme
        val host = uri.host

        var roomCode: String? = null
        val authToken: String? = uri.getQueryParameter("token") ?: uri.getQueryParameter("credential")

        if (!authToken.isNullOrEmpty()) {
            val js = "window.dispatchEvent(new CustomEvent('loopra-auth-token', { detail: { token: '${Uri.encode(authToken)}' } }));"
            mainHandler.postDelayed({
                webView.evaluateJavascript(js, null)
            }, 500)
        }

        if (scheme == "https" && (host == "loopra1.vercel.app" || host == "loopra.app")) {
            roomCode = uri.getQueryParameter("room")
            if (roomCode.isNullOrEmpty() && uri.pathSegments.isNotEmpty()) {
                val firstSegment = uri.pathSegments[0]
                if (firstSegment == "room" && uri.pathSegments.size > 1) {
                    roomCode = uri.pathSegments[1]
                }
            }
        } else if (scheme == "loopra") {
            if (host == "room" || host == "join") {
                roomCode = uri.lastPathSegment
            }
        }

        if (!roomCode.isNullOrEmpty()) {
            val destinationUrl = "https://$ASSET_DOMAIN/index.html?room=${Uri.encode(roomCode)}"
            mainHandler.postDelayed({
                webView.loadUrl(destinationUrl)
            }, 300)
        }
    }

    private fun setupBackHandler() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webAppInterface.canGoBackInWeb || webView.canGoBack()) {
                    // Forward back action to JS frontend
                    evaluateJsControl("back")
                } else {
                    // Root home state: Double tap to exit
                    val currentTime = System.currentTimeMillis()
                    if (currentTime - lastBackPressTime < 2000) {
                        finish()
                    } else {
                        lastBackPressTime = currentTime
                        Toast.makeText(this@MainActivity, getString(R.string.exit_toast), Toast.LENGTH_SHORT).show()
                    }
                }
            }
        })
    }

    fun evaluateJsControl(action: String) {
        val js = "window.dispatchEvent(new CustomEvent('loopra-native-control', { detail: '$action' }));"
        mainHandler.post {
            webView.evaluateJavascript(js, null)
        }
    }

    fun setKeepScreenOn(keepOn: Boolean) {
        if (keepOn) {
            window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    override fun onDestroy() {
        if (activeInstance == this) {
            activeInstance = null
        }
        webView.destroy()
        super.onDestroy()
    }

    companion object {
        private const val TAG = "MainActivity"
        const val ASSET_DOMAIN = "appassets.androidview.app"

        @Volatile
        private var activeInstance: MainActivity? = null

        fun dispatchNativeControlEvent(action: String) {
            activeInstance?.evaluateJsControl(action)
        }
    }
}
