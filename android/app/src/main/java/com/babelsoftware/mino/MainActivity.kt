package com.babelsoftware.mino

import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.InputDevice
import android.view.KeyEvent
import android.view.MotionEvent
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONObject

/**
 * Fullscreen landscape WebView shell for MINO: Rooftop Tale.
 * - Serves offline Vite `dist/` via WebViewAssetLoader at `https://appassets.androidplatform.net/assets/public/index.html`
 * - Preserves `?room=XXXXXX` deep-link parameters from `mino://join` and `https://mino.babelsoftware.app/join`
 * - Passes hardware Gamepad input cleanly to WebView's W3C Gamepad API
 * - Maps Android Back to in-game pause (`mino:back` + Escape key event) instead of closing the app
 * - Exposes `window.MinoPlayGamesBridge` for Play Games Services v2 and native invite sharing
 */
class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var playGamesBridge: PlayGamesBridge

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        applyImmersiveFullscreen()

        val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
        WebView.setWebContentsDebuggingEnabled(isDebuggable)

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        playGamesBridge = PlayGamesBridge(this) { if (::webView.isInitialized) webView else null }

        val initialRoomCode = extractRoomCode(intent)
        if (initialRoomCode != null) {
            playGamesBridge.setPendingInviteRoomCode(initialRoomCode)
        }

        webView = WebView(this).apply {
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT,
            )
            setBackgroundColor(Color.parseColor("#F6F4EE"))
            isFocusable = true
            isFocusableInTouchMode = true
            overScrollMode = WebView.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                mediaPlaybackRequiresUserGesture = false
                allowFileAccess = false
                allowContentAccess = false
                cacheMode = WebSettings.LOAD_DEFAULT
                setSupportZoom(false)
                builtInZoomControls = false
                displayZoomControls = false
                useWideViewPort = true
                loadWithOverviewMode = true
            }

            addJavascriptInterface(playGamesBridge, PlayGamesBridge.JS_BRIDGE_NAME)
            webChromeClient = WebChromeClient()
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest,
                ): WebResourceResponse? {
                    return assetLoader.shouldInterceptRequest(request.url)
                }

                override fun shouldOverrideUrlLoading(
                    view: WebView,
                    request: WebResourceRequest,
                ): Boolean {
                    val uri = request.url
                    // Keep app assets inside the game WebView; hand external HTTP links to the browser.
                    if (uri.host == APP_ASSETS_HOST) {
                        return false
                    }
                    if (uri.scheme == "http" || uri.scheme == "https") {
                        runCatching {
                            startActivity(Intent(Intent.ACTION_VIEW, uri))
                        }
                        return true
                    }
                    return false
                }
            }
        }

        setContentView(webView)
        webView.requestFocus()

        registerBackHandler()

        webView.loadUrl(buildStartUrl(initialRoomCode))
        playGamesBridge.attemptSilentSignIn()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val roomCode = extractRoomCode(intent) ?: return
        playGamesBridge.setPendingInviteRoomCode(roomCode)

        if (::webView.isInitialized) {
            val detail = JSONObject().put("roomCode", roomCode).toString()
            webView.evaluateJavascript(
                "window.dispatchEvent(new CustomEvent('mino:invite', { detail: $detail }));",
                null,
            )
        }
    }

    override fun onResume() {
        super.onResume()
        applyImmersiveFullscreen()
        if (::webView.isInitialized) {
            webView.onResume()
            webView.requestFocus()
        }
    }

    override fun onPause() {
        if (::webView.isInitialized) {
            webView.onPause()
        }
        super.onPause()
    }

    override fun onDestroy() {
        if (::webView.isInitialized) {
            (webView.parent as? ViewGroup)?.removeView(webView)
            webView.removeJavascriptInterface(PlayGamesBridge.JS_BRIDGE_NAME)
            webView.destroy()
        }
        super.onDestroy()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            applyImmersiveFullscreen()
            if (::webView.isInitialized) {
                webView.requestFocus()
            }
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        // Pass hardware Gamepad & D-Pad keys straight through to WebView for W3C Gamepad API,
        // while allowing the system Back button to reach OnBackPressedDispatcher.
        if (
            ::webView.isInitialized &&
            event.keyCode != KeyEvent.KEYCODE_BACK &&
            isGamepadSource(event.source)
        ) {
            if (!webView.hasFocus()) {
                webView.requestFocus()
            }
            if (webView.dispatchKeyEvent(event)) {
                return true
            }
        }
        return super.dispatchKeyEvent(event)
    }

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
        if (::webView.isInitialized && isGamepadSource(event.source)) {
            if (!webView.hasFocus()) {
                webView.requestFocus()
            }
            if (webView.dispatchGenericMotionEvent(event)) {
                return true
            }
        }
        return super.dispatchGenericMotionEvent(event)
    }

    private fun registerBackHandler() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (!::webView.isInitialized) return
                    val js = """
                        (function() {
                          window.dispatchEvent(new CustomEvent('mino:back', { cancelable: true }));
                          var down = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true });
                          window.dispatchEvent(down);
                          window.setTimeout(function() {
                            var up = new KeyboardEvent('keyup', { key: 'Escape', code: 'Escape', keyCode: 27, which: 27, bubbles: true });
                            window.dispatchEvent(up);
                          }, 80);
                        })();
                    """.trimIndent()
                    webView.evaluateJavascript(js, null)
                }
            },
        )
    }

    private fun applyImmersiveFullscreen() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        controller.hide(WindowInsetsCompat.Type.systemBars())
    }

    private fun buildStartUrl(roomCode: String?): String {
        val base = "https://$APP_ASSETS_HOST/assets/public/index.html"
        return if (roomCode != null) {
            "$base?room=${Uri.encode(roomCode)}"
        } else {
            base
        }
    }

    private fun extractRoomCode(intent: Intent?): String? {
        val data: Uri = intent?.data ?: return null
        val isMinoJoin = data.scheme == "mino" && data.host == "join"
        val isHttpsJoin =
            data.scheme == "https" &&
                data.host == "mino.babelsoftware.app" &&
                (data.path?.startsWith("/join") == true)
        if (!isMinoJoin && !isHttpsJoin) return null
        return PlayGamesBridge.sanitizeRoomCode(data.getQueryParameter("room"))
    }

    private fun isGamepadSource(source: Int): Boolean {
        return (source and InputDevice.SOURCE_GAMEPAD) == InputDevice.SOURCE_GAMEPAD ||
            (source and InputDevice.SOURCE_JOYSTICK) == InputDevice.SOURCE_JOYSTICK ||
            (source and InputDevice.SOURCE_DPAD) == InputDevice.SOURCE_DPAD
    }

    companion object {
        private const val APP_ASSETS_HOST = "appassets.androidplatform.net"
    }
}
