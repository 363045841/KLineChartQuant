/**
 * 宿主网络传输：用 OkHttp 代发 Web 请求与 SSE 连接，只通过协议消息把结果回传 WebView。
 *
 * 明文 HTTP 出站只发生在这一层，由 HostNetworkPolicy 在请求前校验地址；
 * 请求取消、页面重载与销毁都会取消在途调用，不在后台保留悬挂连接。
 */
package com.nebutra.kcq

import okhttp3.Call
import okhttp3.Callback
import okhttp3.Dispatcher
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okio.BufferedSource
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

internal class HostNetwork(
    private val post: (String) -> Unit,
) {
    private val httpCalls = ConcurrentHashMap<String, Call>()
    private val streamCalls = ConcurrentHashMap<String, Call>()
    private val client =
        OkHttpClient
            .Builder()
            .dispatcher(
                Dispatcher().apply {
                    maxRequests = 64
                    maxRequestsPerHost = 16
                },
            ).followRedirects(false)
            .followSslRedirects(false)
            .connectTimeout(10, TimeUnit.SECONDS)
            // 长连接与 SSE 的存活时间由 Web 的 AbortSignal 与显式关闭决定，读超时不能误杀流。
            .readTimeout(0, TimeUnit.SECONDS)
            .writeTimeout(15, TimeUnit.SECONDS)
            .build()

    /**
     * 代发单次 HTTP 请求并把状态、正文或失败回传 Web。
     *
     * @param message 通过协议校验的 HTTP 请求命令
     */
    fun request(message: ShellInboundMessage.HttpRequest) {
        val policyError = HostNetworkPolicy.validate(message.url)
        if (policyError != null) {
            post(encodeHttpError(message.requestId, ShellNetworkErrorKind.POLICY, policyError))
            return
        }
        val request =
            try {
                buildRequest(message.url, message.method, message.headers, message.body)
            } catch (error: IllegalArgumentException) {
                post(
                    encodeHttpError(
                        message.requestId,
                        ShellNetworkErrorKind.INTERNAL,
                        error.message ?: "Invalid HTTP request",
                    ),
                )
                return
            }
        val call = client.newCall(request)
        httpCalls[message.requestId] = call
        call.enqueue(
            object : Callback {
                override fun onFailure(
                    call: Call,
                    e: IOException,
                ) {
                    if (httpCalls.remove(message.requestId) == null) return
                    post(
                        encodeHttpError(
                            message.requestId,
                            ShellNetworkErrorKind.NETWORK,
                            e.message ?: e.javaClass.simpleName,
                        ),
                    )
                }

                override fun onResponse(
                    call: Call,
                    response: Response,
                ) {
                    response.use {
                        if (httpCalls.remove(message.requestId) == null) return
                        try {
                            val body = it.body?.string().orEmpty()
                            post(encodeHttpResponse(message.requestId, it.code, it.message, body))
                        } catch (error: IOException) {
                            post(
                                encodeHttpError(
                                    message.requestId,
                                    ShellNetworkErrorKind.NETWORK,
                                    error.message ?: error.javaClass.simpleName,
                                ),
                            )
                        }
                    }
                }
            },
        )
    }

    /**
     * 取消单次 HTTP 请求；被取消的请求不再产生回执。
     *
     * @param requestId 请求标识
     */
    fun abort(requestId: String) {
        httpCalls.remove(requestId)?.cancel()
    }

    /**
     * 打开 SSE 连接；连接成功、数据帧与结束/失败分别通过宿主消息回传。
     *
     * @param message 通过协议校验的 SSE 打开命令
     */
    fun openStream(message: ShellInboundMessage.StreamOpen) {
        val policyError = HostNetworkPolicy.validate(message.url)
        if (policyError != null) {
            post(encodeStreamError(message.requestId, policyError))
            return
        }
        val request =
            try {
                Request
                    .Builder()
                    .url(message.url)
                    .header("Accept", "text/event-stream")
                    .header("Cache-Control", "no-cache")
                    .get()
                    .build()
            } catch (error: IllegalArgumentException) {
                post(encodeStreamError(message.requestId, error.message ?: "Invalid stream URL"))
                return
            }
        val call = client.newCall(request)
        streamCalls[message.requestId] = call
        call.enqueue(
            object : Callback {
                override fun onFailure(
                    call: Call,
                    e: IOException,
                ) {
                    if (streamCalls.remove(message.requestId) == null) return
                    post(encodeStreamError(message.requestId, e.message ?: e.javaClass.simpleName))
                }

                override fun onResponse(
                    call: Call,
                    response: Response,
                ) {
                    response.use {
                        if (!streamCalls.containsKey(message.requestId)) return
                        if (!it.isSuccessful) {
                            if (streamCalls.remove(message.requestId) == null) return
                            post(encodeStreamError(message.requestId, "HTTP ${it.code}"))
                            return
                        }
                        val source = it.body?.source()
                        if (source == null) {
                            if (streamCalls.remove(message.requestId) == null) return
                            post(encodeStreamError(message.requestId, "Empty SSE response"))
                            return
                        }
                        post(encodeStreamOpened(message.requestId))
                        readStream(message.requestId, call, source)
                    }
                }
            },
        )
    }

    /**
     * 主动关闭 SSE 连接；不产生错误回执。
     *
     * @param requestId 请求标识
     */
    fun closeStream(requestId: String) {
        streamCalls.remove(requestId)?.cancel()
    }

    /** 页面重载或离开时取消全部在途调用，不向旧页面发送迟到回执。 */
    fun reset() {
        cancelAll(httpCalls)
        cancelAll(streamCalls)
    }

    /** 释放 OkHttp 资源；调用后宿主网络层不可再使用。 */
    fun dispose() {
        reset()
        client.dispatcher.cancelAll()
        client.dispatcher.executorService.shutdown()
        client.connectionPool.evictAll()
    }

    /** 在 OkHttp 回调线程内顺序消费 SSE 行，连接结束或失败只上报一次错误。 */
    private fun readStream(
        requestId: String,
        call: Call,
        source: BufferedSource,
    ) {
        val parser = SseEventParser()
        try {
            while (!call.isCanceled()) {
                val line = source.readUtf8Line() ?: break
                val event = parser.feed(line) ?: continue
                if (!streamCalls.containsKey(requestId)) return
                post(encodeStreamData(requestId, event))
            }
        } catch (_: IOException) {
            // 取消导致的读失败由 streamCalls 归属判断是否上报，这里只负责收敛循环。
        }
        if (streamCalls.remove(requestId) != null) {
            post(encodeStreamError(requestId, "SSE connection ended"))
        }
    }

    /** 构造单次请求；GET 不带正文，POST/PUT/PATCH 缺正文时以空正文发出。 */
    private fun buildRequest(
        url: String,
        method: String,
        headers: Map<String, String>,
        body: String?,
    ): Request {
        val builder = Request.Builder().url(url)
        for ((name, value) in headers) builder.header(name, value)
        val requestBody =
            when {
                body != null -> body.toRequestBody(null)
                method in METHODS_REQUIRING_BODY -> "".toRequestBody(null)
                else -> null
            }
        return builder.method(method, requestBody).build()
    }

    /** 取消并清空指定请求表，阻止回调继续回传。 */
    private fun cancelAll(calls: ConcurrentHashMap<String, Call>) {
        for (requestId in calls.keys.toList()) {
            calls.remove(requestId)?.cancel()
        }
    }

    private companion object {
        val METHODS_REQUIRING_BODY = setOf("POST", "PUT", "PATCH")
    }
}
