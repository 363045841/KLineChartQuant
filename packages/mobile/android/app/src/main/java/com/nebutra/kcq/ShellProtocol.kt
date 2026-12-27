/**
 * WebView 与 Android 宿主之间的外壳协议 v1：校验入站命令并编码完整状态快照。
 */
package com.nebutra.kcq

import org.json.JSONException
import org.json.JSONObject

internal const val SHELL_PROTOCOL_VERSION = 1
private const val MAX_SHELL_MESSAGE_LENGTH = 4096

/** Web 发给宿主的合法消息；未知或畸形消息解析为 null。 */
internal sealed interface ShellInboundMessage {
    /** 页面已就绪，请求宿主回发当前完整状态。 */
    data object Ready : ShellInboundMessage

    /** 请求进入或退出全屏；requestId 由宿主原样回显。 */
    data class SetFullscreen(
        val enabled: Boolean,
        val requestId: String,
    ) : ShellInboundMessage
}

/**
 * 解析 Web 消息；版本、类型或字段不合法时拒绝。
 *
 * @param raw Web 通过消息桥发送的原始文本
 * @returns 合法入站消息或 null
 */
internal fun parseShellInboundMessage(raw: String): ShellInboundMessage? {
    if (raw.isEmpty() || raw.length > MAX_SHELL_MESSAGE_LENGTH) return null
    return try {
        val json = JSONObject(raw)
        if (json.opt("v") != SHELL_PROTOCOL_VERSION) return null
        when (json.opt("type")) {
            "ready" -> ShellInboundMessage.Ready
            "fullscreen.set" -> {
                val enabled = json.opt("enabled")
                val requestId = json.opt("requestId")
                if (
                    enabled is Boolean &&
                    requestId is String &&
                    requestId.isNotEmpty() &&
                    requestId.length <= 64
                ) {
                    ShellInboundMessage.SetFullscreen(enabled, requestId)
                } else {
                    null
                }
            }
            else -> null
        }
    } catch (_: JSONException) {
        null
    }
}

/**
 * 编码宿主完整状态快照；requestId 仅回显对应命令。
 *
 * @param fullscreen 宿主当前是否处于全屏
 * @param requestId 对应 Web 命令的标识，可为空
 * @returns 协议 JSON 字符串
 */
internal fun encodeShellState(
    fullscreen: Boolean,
    requestId: String? = null,
): String {
    val state = JSONObject().put("fullscreen", fullscreen)
    val message =
        JSONObject()
            .put("v", SHELL_PROTOCOL_VERSION)
            .put("type", "state")
            .put("state", state)
    if (requestId != null) message.put("requestId", requestId)
    return message.toString()
}
