/**
 * WebView 消息桥：仅接受本地 appassets 来源，转发全屏命令并推送宿主状态快照。
 */
package com.nebutra.kcq

import android.net.Uri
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

    /** 清理当前页面的回执通道；页面重载后等待新的 ready 握手。 */
    fun resetReplyProxy() {
        replyProxy = null
    }

    /**
     * 向当前页面推送宿主完整状态快照。
     *
     * @param fullscreen 宿主当前是否处于全屏
     */
    fun publishState(fullscreen: Boolean) {
        replyProxy?.postMessage(encodeShellState(fullscreen))
    }

    /** 释放监听并断开回执通道。 */
    fun dispose() {
        replyProxy = null
        if (!attached) return
        attached = false
        WebViewCompat.removeWebMessageListener(webView, OBJECT_NAME)
    }

    /** 校验消息并在宿主状态变更后原样回显 requestId。 */
    private fun handleMessage(
        message: WebMessageCompat,
        proxy: JavaScriptReplyProxy,
    ) {
        if (message.type != WebMessageCompat.TYPE_STRING) return
        val raw = message.data ?: return
        replyProxy = proxy
        when (val inbound = parseShellInboundMessage(raw) ?: return) {
            ShellInboundMessage.Ready -> proxy.postMessage(encodeShellState(readFullscreen()))
            is ShellInboundMessage.SetFullscreen -> {
                val actual = writeFullscreen(inbound.enabled)
                proxy.postMessage(encodeShellState(actual, inbound.requestId))
            }
        }
    }

    private companion object {
        const val TAG = "KCQShellBridge"
        const val OBJECT_NAME = "kcqShell"
        val ALLOWED_ORIGINS = setOf("https://${ShellUrlPolicy.ASSET_AUTHORITY}")
    }
}
