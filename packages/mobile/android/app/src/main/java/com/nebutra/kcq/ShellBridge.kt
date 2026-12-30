/**
 * WebView 消息桥：仅接受本地 appassets 来源，转发全屏与网络命令并推送宿主完整状态快照。
 */
package com.nebutra.kcq

import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import com.nebutra.kcq.web.ShellUrlPolicy

/**
 * 在 WebView 与 Activity 之间桥接外壳能力。
 *
 * @param webView 承载页面的 WebView
 * @param readFullscreen 读取宿主当前全屏状态
 * @param writeFullscreen 请求宿主切换全屏并返回实际状态
 */
internal class ShellBridge(
    private val webView: WebView,
    private val readFullscreen: () -> Boolean,
    private val writeFullscreen: (Boolean) -> Boolean,
) {
    private var replyProxy: JavaScriptReplyProxy? = null
    private var attached = false
    private val mainHandler = Handler(Looper.getMainLooper())
    private val network = HostNetwork { message -> postToWeb(message) }

    /** 注册只对本地安全来源开放的消息对象；不支持时记录并保持能力关闭。 */
    fun attach() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            Log.w(TAG, "当前 WebView 不支持 WEB_MESSAGE_LISTENER，宿主桥未启用")
            return
        }
        WebViewCompat.addWebMessageListener(
            webView,
            OBJECT_NAME,
            ALLOWED_ORIGINS,
            object : WebViewCompat.WebMessageListener {
                override fun onPostMessage(
                    view: WebView,
                    message: WebMessageCompat,
                    sourceOrigin: Uri,
                    isMainFrame: Boolean,
                    proxy: JavaScriptReplyProxy,
                ) {
                    if (!isMainFrame) return
                    handleMessage(message, proxy)
                }
            },
        )
        attached = true
    }

    /** 清理当前页面的回执通道并取消在途网络请求；页面重载后等待新的 ready 握手。 */
    fun resetReplyProxy() {
        replyProxy = null
        network.reset()
    }

    /**
     * 向当前页面推送宿主完整状态快照。
     *
     * @param fullscreen 宿主当前是否处于全屏
     */
    fun publishState(fullscreen: Boolean) {
        postToWeb(encodeShellState(fullscreen))
    }

    /** 释放监听、取消网络调用并断开回执通道。 */
    fun dispose() {
        replyProxy = null
        network.dispose()
        mainHandler.removeCallbacksAndMessages(null)
        if (!attached) return
        attached = false
        WebViewCompat.removeWebMessageListener(webView, OBJECT_NAME)
    }

    /** 把消息投递到当前页面的回复代理；在后台线程生成的消息统一切回主线程发送。 */
    private fun postToWeb(message: String) {
        val proxy = replyProxy ?: return
        mainHandler.post {
            if (replyProxy !== proxy) return@post
            try {
                proxy.postMessage(message)
            } catch (error: RuntimeException) {
                Log.w(TAG, "宿主消息发送失败", error)
            }
        }
    }

    /** 校验消息并分发到外壳状态或宿主网络；requestId 只在对应回执中原样回显。 */
    private fun handleMessage(
        message: WebMessageCompat,
        proxy: JavaScriptReplyProxy,
    ) {
        if (message.type != WebMessageCompat.TYPE_STRING) return
        val raw = message.data ?: return
        replyProxy = proxy
        when (val inbound = parseShellInboundMessage(raw) ?: return) {
            ShellInboundMessage.Ready -> publishState(readFullscreen())
            is ShellInboundMessage.SetFullscreen -> {
                val actual = writeFullscreen(inbound.enabled)
                postToWeb(encodeShellState(actual, inbound.requestId))
            }
            is ShellInboundMessage.HttpRequest -> network.request(inbound)
            is ShellInboundMessage.HttpAbort -> network.abort(inbound.requestId)
            is ShellInboundMessage.StreamOpen -> network.openStream(inbound)
            is ShellInboundMessage.StreamClose -> network.closeStream(inbound.requestId)
        }
    }

    private companion object {
        const val TAG = "KCQShellBridge"
        const val OBJECT_NAME = "kcqShell"
        val ALLOWED_ORIGINS = setOf("https://${ShellUrlPolicy.ASSET_AUTHORITY}")
    }
}
