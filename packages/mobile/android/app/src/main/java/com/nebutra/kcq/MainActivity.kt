/**
 * KCQ Android 原生外壳。
 *
 * 只负责系统 WebView 宿主：本地 web 产物通过 WebViewAssetLoader 以安全上下文提供，
 * 业务 UI、图表与数据请求全部留在 Web 侧；原生侧处理安全区、全屏、返回键、外链与调试开关。
 */
package com.nebutra.kcq

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.util.Log
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.graphics.Insets
import androidx.core.graphics.toColorInt
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewClientCompat
import com.nebutra.kcq.web.ShellUrlPolicy

class MainActivity : ComponentActivity() {
    private lateinit var root: FrameLayout
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private lateinit var systemUi: SystemUiController
    private var shellBridge: ShellBridge? = null

    /** 等待 Web 侧返回结果期间阻止连续返回触发重复 history.back。 */
    private var backPending = false

    /** 全屏宿主状态：Web 只请求，系统栏、安全区和生命周期由宿主统一维护。 */
    private var isFullscreen = false

    /** 页面入口走 appassets 安全来源，避免 file:// 下 Worker / IndexedDB 等能力受限。 */
    private val entryUrl = "https://${ShellUrlPolicy.ASSET_AUTHORITY}/index.html"

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        isFullscreen = savedInstanceState?.getBoolean(KEY_FULLSCREEN, false) ?: false
        window.decorView.setBackgroundColor(BG_COLOR.toColorInt())
        // 深色背景配浅色系统栏图标；真正的安全区留白由 applySafeAreaPadding 统一处理。
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(Color.TRANSPARENT),
        )
        systemUi = SystemUiController(window)

        assetLoader =
            WebViewAssetLoader
                .Builder()
                .addPathHandler("/", PrefixedAssetsPathHandler(applicationContext, "web"))
                .build()

        root =
            FrameLayout(this).apply {
                setBackgroundColor(BG_COLOR.toColorInt())
                layoutParams =
                    ViewGroup.LayoutParams(
                        ViewGroup.LayoutParams.MATCH_PARENT,
                        ViewGroup.LayoutParams.MATCH_PARENT,
                    )
            }
        webView = createWebView()
        root.addView(webView)
        setContentView(root)
        registerBackNavigation()
        applySafeAreaPadding()
        applyFullscreenSystemUi()

        if (savedInstanceState == null) {
            webView.loadUrl(entryUrl)
        } else {
            webView.restoreState(savedInstanceState)
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean(KEY_FULLSCREEN, isFullscreen)
        webView.saveState(outState)
    }

    override fun onResume() {
        super.onResume()
        // 从后台返回时系统可能重新显示系统栏，按宿主全屏状态恢复。
        systemUi.apply(isFullscreen)
    }

    override fun onDestroy() {
        shellBridge?.dispose()
        shellBridge = null
        webView.stopLoading()
        webView.destroy()
        super.onDestroy()
    }

    /**
     * 通过 AndroidX 返回分发注册。
     *
     * SPA 的页面层由统一导航服务写入 history.state.kcqNavigation；先询问 Web 是否存在可返回层，
     * 存在则让 Web 调用 history.back() 触发同一条 popstate 路径；没有页面层时先退出全屏，
     * 再处理普通历史记录，最后才退出应用。
     */
    private fun registerBackNavigation() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (backPending) return
                    backPending = true
                    webView.evaluateJavascript(BACK_HISTORY_SCRIPT) { result ->
                        backPending = false
                        if (result == "true") return@evaluateJavascript
                        if (isFullscreen) {
                            setFullscreen(false)
                            shellBridge?.publishState(false)
                            return@evaluateJavascript
                        }
                        if (webView.canGoBack()) {
                            webView.goBack()
                            return@evaluateJavascript
                        }
                        isEnabled = false
                        onBackPressedDispatcher.onBackPressed()
                        isEnabled = true
                    }
                }
            },
        )
    }

    /** 创建并配置系统 WebView；禁掉不需要的文件访问与多窗口，减少暴露面。 */
    @SuppressLint("SetJavaScriptEnabled")
    private fun createWebView(): WebView {
        val view =
            WebView(this).apply {
                layoutParams =
                    FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT,
                    )
                setBackgroundColor(BG_COLOR.toColorInt())
                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
                settings.javaScriptCanOpenWindowsAutomatically = false
                settings.setSupportMultipleWindows(false)
                settings.mediaPlaybackRequiresUserGesture = false
                webViewClient = LocalContentClient()
                webChromeClient = ConsoleChromeClient()
                if (BuildConfig.DEBUG) {
                    WebView.setWebContentsDebuggingEnabled(true)
                }
            }
        shellBridge =
            ShellBridge(
                webView = view,
                readFullscreen = { isFullscreen },
                writeFullscreen = { enabled -> setFullscreen(enabled) },
            ).also { it.attach() }
        return view
    }

    /**
     * 切换宿主全屏并同步系统栏与安全区。
     *
     * @param enabled 目标全屏状态
     * @return 应用后的实际全屏状态
     */
    private fun setFullscreen(enabled: Boolean): Boolean {
        if (isFullscreen == enabled) return isFullscreen
        isFullscreen = enabled
        applyFullscreenSystemUi()
        return isFullscreen
    }

    /** 应用系统栏状态并请求重新分发 insets，让安全区 padding 按全屏模式重算。 */
    private fun applyFullscreenSystemUi() {
        systemUi.apply(isFullscreen)
        ViewCompat.requestApplyInsets(root)
    }

    /**
     * 宿主独占安全区：把系统栏、刘海与键盘折算为 root padding。
     *
     * 返回清零后的 insets 而非 CONSUMED：告知 WebView 这些区域已由宿主处理，
     * 同时保留后续状态变化的通知，避免旧 padding 滞留形成幽灵留白。
     */
    private fun applySafeAreaPadding() {
        ViewCompat.setOnApplyWindowInsetsListener(root) { view, windowInsets ->
            val systemBars = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars())
            val displayCutout = windowInsets.getInsets(WindowInsetsCompat.Type.displayCutout())
            val ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime())
            val padding = resolveSafeAreaPadding(systemBars, displayCutout, ime.bottom, isFullscreen)
            view.setPadding(padding.left, padding.top, padding.right, padding.bottom)
            val handledTypes =
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            val builder = WindowInsetsCompat.Builder(windowInsets)
            builder.setInsets(handledTypes, Insets.NONE)
            builder.build()
        }
        ViewCompat.requestApplyInsets(root)
    }

    /** 只放行同源本地资源；其它链接交给系统浏览器，避免 WebView 被导航到外部页面。 */
    private inner class LocalContentClient : WebViewClientCompat() {
        override fun shouldInterceptRequest(
            view: WebView,
            request: WebResourceRequest,
        ): WebResourceResponse? = assetLoader.shouldInterceptRequest(request.url)

        override fun shouldOverrideUrlLoading(
            view: WebView,
            request: WebResourceRequest,
        ): Boolean {
            val url = request.url
            if (ShellUrlPolicy.isInternal(url.scheme, url.authority)) return false
            openExternally(url)
            return true
        }

        override fun onPageStarted(
            view: WebView?,
            url: String?,
            favicon: Bitmap?,
        ) {
            if (view === webView) shellBridge?.resetReplyProxy()
        }

        /** 渲染进程被系统回收或崩溃时重建 WebView，避免整个 App 被带走。 */
        override fun onRenderProcessGone(
            view: WebView,
            detail: RenderProcessGoneDetail,
        ): Boolean {
            Log.e(TAG, "WebView 渲染进程退出：crash=${detail.didCrash()}")
            backPending = false
            if (view !== webView) return true
            shellBridge?.dispose()
            root.removeView(webView)
            webView.destroy()
            webView = createWebView()
            root.addView(webView)
            webView.loadUrl(entryUrl)
            ViewCompat.requestApplyInsets(root)
            return true
        }
    }

    /** 把 Web 侧 console 输出转发到 logcat，便于真机调试。 */
    private inner class ConsoleChromeClient : WebChromeClient() {
        override fun onConsoleMessage(message: ConsoleMessage): Boolean {
            val text = "${message.message()} (${message.sourceId()}:${message.lineNumber()})"
            when (message.messageLevel()) {
                ConsoleMessage.MessageLevel.ERROR -> Log.e(TAG, text)
                ConsoleMessage.MessageLevel.WARNING -> Log.w(TAG, text)
                else -> Log.i(TAG, text)
            }
            return true
        }
    }

    /**
     * 给 assets 根目录加一层子目录前缀。
     *
     * Vite 产物以 /assets 绝对路径引用资源，统一映射到 assets/web 下，避免与构建产物目录同名冲突。
     */
    private class PrefixedAssetsPathHandler(
        context: Context,
        private val prefix: String,
    ) : WebViewAssetLoader.PathHandler {
        private val delegate = WebViewAssetLoader.AssetsPathHandler(context)

        override fun handle(path: String): WebResourceResponse? = delegate.handle("$prefix/${path.trimStart('/')}")
    }

    /** 用系统浏览器打开外部链接；找不到浏览器时只记录日志，不让 App 崩溃。 */
    private fun openExternally(url: Uri) {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, url))
        } catch (_: ActivityNotFoundException) {
            Log.w(TAG, "无法打开外部链接: $url")
        }
    }

    private companion object {
        const val TAG = "KCQShell"
        const val BG_COLOR = "#0B0E11"
        const val KEY_FULLSCREEN = "kcq.shell.fullscreen"

        /**
         * 询问统一导航服务当前是否有可关闭层；键名与 Vue 导航服务共享的 history.state 契约一致。
         * 存在层时由 Web 执行 history.back()，返回 true 表示本次返回已被应用内处理。
         */
        const val BACK_HISTORY_SCRIPT =
            "(function(){var s=history.state;var l=s&&s.kcqNavigation;" +
                "if(Array.isArray(l)&&l.length>0){history.back();return true;}return false;})()"
    }
}
