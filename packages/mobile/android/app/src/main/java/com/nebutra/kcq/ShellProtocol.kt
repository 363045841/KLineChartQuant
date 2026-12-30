/**
 * WebView 与 Android 宿主之间的外壳协议 v2：校验入站命令并编码状态快照与网络回执。
 */
package com.nebutra.kcq

import org.json.JSONException
import org.json.JSONObject

internal const val SHELL_PROTOCOL_VERSION = 2
private const val MAX_SHELL_MESSAGE_LENGTH = 64 * 1024
private const val MAX_REQUEST_ID_LENGTH = 64
private const val MAX_URL_LENGTH = 4096
private const val MAX_METHOD_LENGTH = 16
private const val MAX_HEADER_COUNT = 32
private const val MAX_HEADER_NAME_LENGTH = 128
private const val MAX_HEADER_VALUE_LENGTH = 2048
private val ALLOWED_METHODS = setOf("GET", "POST", "PUT", "DELETE", "PATCH", "HEAD", "OPTIONS")

/** 宿主网络层的失败分类；Web 按分类决定是否保留原生网络错误的重试语义。 */
internal enum class ShellNetworkErrorKind(
    val wire: String,
) {
    NETWORK("network"),
    POLICY("policy"),
    INTERNAL("internal"),
}

/** Web 发给宿主的合法消息；未知、畸形或越界消息解析为 null。 */
internal sealed interface ShellInboundMessage {
    /** 页面已就绪，请求宿主回发当前完整状态。 */
    data object Ready : ShellInboundMessage

    /** 请求进入或退出全屏；requestId 由宿主原样回显。 */
    data class SetFullscreen(
        val enabled: Boolean,
        val requestId: String,
    ) : ShellInboundMessage

    /** 宿主网络层代发的单次 HTTP 请求。 */
    data class HttpRequest(
        val requestId: String,
        val url: String,
        val method: String,
        val headers: Map<String, String>,
        val body: String?,
    ) : ShellInboundMessage

    /** 取消耗时中的单次 HTTP 请求。 */
    data class HttpAbort(
        val requestId: String,
    ) : ShellInboundMessage

    /** 打开唯一一条 SSE 连接；事件通过宿主消息回流。 */
    data class StreamOpen(
        val requestId: String,
        val url: String,
    ) : ShellInboundMessage

    /** 主动关闭 SSE 连接，不产生错误回执。 */
    data class StreamClose(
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
            "fullscreen.set" -> parseSetFullscreen(json)
            "http.request" -> parseHttpRequest(json)
            "http.abort" -> parseRequestId(json)?.let(ShellInboundMessage::HttpAbort)
            "stream.open" -> parseStreamOpen(json)
            "stream.close" -> parseRequestId(json)?.let(ShellInboundMessage::StreamClose)
            else -> null
        }
    } catch (_: JSONException) {
        null
    }
}

/** 解析全屏命令；enabled 必须是布尔值，requestId 必须是非空有限长度字符串。 */
private fun parseSetFullscreen(json: JSONObject): ShellInboundMessage.SetFullscreen? {
    val enabled = json.opt("enabled")
    val requestId = parseRequestId(json) ?: return null
    if (enabled !is Boolean) return null
    return ShellInboundMessage.SetFullscreen(enabled, requestId)
}

/** 解析 HTTP 请求命令；header 与 body 按字段类型严格收窄，不做默认值补齐。 */
private fun parseHttpRequest(json: JSONObject): ShellInboundMessage.HttpRequest? {
    val requestId = parseRequestId(json) ?: return null
    val url = parseUrl(json) ?: return null
    val method = json.opt("method")
    if (
        method !is String ||
        method.length > MAX_METHOD_LENGTH ||
        method !in ALLOWED_METHODS
    ) {
        return null
    }
    val headers = parseHeaders(json.opt("headers")) ?: return null
    val body =
        if (!json.has("body") || json.isNull("body")) {
            null
        } else {
            val value = json.opt("body")
            if (value !is String) return null
            value
        }
    return ShellInboundMessage.HttpRequest(requestId, url, method, headers, body)
}

/** 解析 SSE 打开命令；URL 与请求 ID 规则与 HTTP 请求一致。 */
private fun parseStreamOpen(json: JSONObject): ShellInboundMessage.StreamOpen? {
    val requestId = parseRequestId(json) ?: return null
    val url = parseUrl(json) ?: return null
    return ShellInboundMessage.StreamOpen(requestId, url)
}

/** 读取请求 ID；空串与超长 ID 都视为协议错误。 */
private fun parseRequestId(json: JSONObject): String? {
    val value = json.opt("requestId")
    return if (value is String && value.isNotEmpty() && value.length <= MAX_REQUEST_ID_LENGTH) {
        value
    } else {
        null
    }
}

/** 读取 URL 字段；非空且有长度上限，语义合法性由 HostNetworkPolicy 判定。 */
private fun parseUrl(json: JSONObject): String? {
    val value = json.opt("url")
    return if (value is String && value.isNotEmpty() && value.length <= MAX_URL_LENGTH) value else null
}

/** 读取扁平字符串 header 表；拒绝非对象、超量与非法字段类型。 */
private fun parseHeaders(value: Any?): Map<String, String>? {
    if (value !is JSONObject || value.length() > MAX_HEADER_COUNT) return null
    val result = linkedMapOf<String, String>()
    val keys = value.keys()
    while (keys.hasNext()) {
        val name = keys.next()
        val headerValue = value.opt(name)
        if (name.isEmpty() || name.length > MAX_HEADER_NAME_LENGTH) return null
        if (headerValue !is String || headerValue.length > MAX_HEADER_VALUE_LENGTH) return null
        result[name] = headerValue
    }
    return result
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

/**
 * 编码单次 HTTP 回执；HTTP 错误状态也走本消息，交给 Web 解析错误 envelope。
 *
 * @param requestId 对应请求标识
 * @param status HTTP 状态码
 * @param statusText HTTP 原因短语
 * @param body 完整响应文本
 * @returns 协议 JSON 字符串
 */
internal fun encodeHttpResponse(
    requestId: String,
    status: Int,
    statusText: String,
    body: String,
): String =
    JSONObject()
        .put("v", SHELL_PROTOCOL_VERSION)
        .put("type", "http.response")
        .put("requestId", requestId)
        .put("status", status)
        .put("statusText", statusText)
        .put("body", body)
        .toString()

/**
 * 编码宿主网络层失败；kind 区分原生网络错误、策略拒绝与内部错误。
 *
 * @param requestId 对应请求标识
 * @param kind 失败分类
 * @param message 可读失败原因
 * @returns 协议 JSON 字符串
 */
internal fun encodeHttpError(
    requestId: String,
    kind: ShellNetworkErrorKind,
    message: String,
): String =
    JSONObject()
        .put("v", SHELL_PROTOCOL_VERSION)
        .put("type", "http.error")
        .put("requestId", requestId)
        .put("kind", kind.wire)
        .put("message", message)
        .toString()

/** 编码 SSE 连接已建立事件；此后才允许发送 data 事件。 */
internal fun encodeStreamOpened(requestId: String): String =
    JSONObject()
        .put("v", SHELL_PROTOCOL_VERSION)
        .put("type", "stream.opened")
        .put("requestId", requestId)
        .toString()

/** 编码单条 SSE data 事件，只透传协议负载，不解析业务帧。 */
internal fun encodeStreamData(
    requestId: String,
    data: String,
): String =
    JSONObject()
        .put("v", SHELL_PROTOCOL_VERSION)
        .put("type", "stream.data")
        .put("requestId", requestId)
        .put("data", data)
        .toString()

/** 编码 SSE 连接失败或远端结束事件；每条连接最多上报一次。 */
internal fun encodeStreamError(
    requestId: String,
    message: String,
): String =
    JSONObject()
        .put("v", SHELL_PROTOCOL_VERSION)
        .put("type", "stream.error")
        .put("requestId", requestId)
        .put("message", message)
        .toString()
