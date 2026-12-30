/** 宿主桥协议单元测试：严格校验版本与字段，并验证状态快照和网络回执编码。 */
package com.nebutra.kcq

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ShellProtocolTest {
    @Test
    fun parsesReadyAndFullscreenCommands() {
        assertEquals(
            ShellInboundMessage.Ready,
            parseShellInboundMessage("""{"v":2,"type":"ready"}"""),
        )
        assertEquals(
            ShellInboundMessage.SetFullscreen(enabled = true, requestId = "req-1"),
            parseShellInboundMessage(
                """{"v":2,"type":"fullscreen.set","requestId":"req-1","enabled":true}""",
            ),
        )
    }

    @Test
    fun parsesHttpAndStreamCommands() {
        assertEquals(
            ShellInboundMessage.HttpRequest(
                requestId = "http-1",
                url = "http://192.168.10.5:8080/api/v2/market-data/sources/gotdx/probe",
                method = "GET",
                headers = mapOf("Content-Type" to "application/json"),
                body = """{"sourceId":"gotdx"}""",
            ),
            parseShellInboundMessage(
                """{"v":2,"type":"http.request","requestId":"http-1",""" +
                    """"url":"http://192.168.10.5:8080/api/v2/market-data/sources/gotdx/probe",""" +
                    """"method":"GET","headers":{"Content-Type":"application/json"},""" +
                    """"body":"{\"sourceId\":\"gotdx\"}"}""",
            ),
        )
        assertEquals(
            ShellInboundMessage.HttpAbort(requestId = "http-1"),
            parseShellInboundMessage("""{"v":2,"type":"http.abort","requestId":"http-1"}"""),
        )
        assertEquals(
            ShellInboundMessage.StreamOpen(
                requestId = "stream-1",
                url = "http://192.168.10.5:8080/api/v2/market-data/stream?sourceId=gotdx",
            ),
            parseShellInboundMessage(
                """{"v":2,"type":"stream.open","requestId":"stream-1",""" +
                    """"url":"http://192.168.10.5:8080/api/v2/market-data/stream?sourceId=gotdx"}""",
            ),
        )
        assertEquals(
            ShellInboundMessage.StreamClose(requestId = "stream-1"),
            parseShellInboundMessage("""{"v":2,"type":"stream.close","requestId":"stream-1"}"""),
        )
    }

    @Test
    fun rejectsMalformedOrUnsupportedMessages() {
        val invalidMessages =
            listOf(
                "not-json",
                "[]",
                """{"v":1,"type":"ready"}""",
                """{"v":"2","type":"ready"}""",
                """{"v":2,"type":"fullscreen.set","requestId":"x"}""",
                """{"v":2,"type":"fullscreen.set","requestId":"","enabled":true}""",
                """{"v":2,"type":"fullscreen.set","requestId":"x","enabled":"true"}""",
                """{"v":2,"type":"http.request","url":"http://127.0.0.1:8080","method":"GET","headers":{}}""",
                """{"v":2,"type":"http.request","requestId":"x","url":"http://127.0.0.1:8080","method":"TRACE","headers":{}}""",
                """{"v":2,"type":"http.request","requestId":"x","url":"http://127.0.0.1:8080","method":"GET","headers":[]}""",
                """{"v":2,"type":"http.request","requestId":"x","url":"http://127.0.0.1:8080","method":"GET","headers":{"a":1}}""",
                """{"v":2,"type":"http.request","requestId":"x","url":"http://127.0.0.1:8080","method":"POST","headers":{},"body":1}""",
                """{"v":2,"type":"http.abort","requestId":""}""",
                """{"v":2,"type":"stream.open","requestId":"x"}""",
                """{"v":2,"type":"stream.close","requestId":7}""",
            )
        for (raw in invalidMessages) {
            assertNull(raw, parseShellInboundMessage(raw))
        }
    }

    @Test
    fun encodesFullSnapshotWithOptionalRequestId() {
        val withoutRequest = JSONObject(encodeShellState(fullscreen = true))
        assertEquals(SHELL_PROTOCOL_VERSION, withoutRequest.getInt("v"))
        assertEquals("state", withoutRequest.getString("type"))
        assertEquals(true, withoutRequest.getJSONObject("state").getBoolean("fullscreen"))
        assertEquals(false, withoutRequest.has("requestId"))

        val withRequest = JSONObject(encodeShellState(fullscreen = false, requestId = "req-2"))
        assertEquals("req-2", withRequest.getString("requestId"))
        assertEquals(false, withRequest.getJSONObject("state").getBoolean("fullscreen"))
    }

    @Test
    fun encodesNetworkMessagesWithProtocolVersion() {
        val response =
            JSONObject(
                encodeHttpResponse(
                    requestId = "http-1",
                    status = 200,
                    statusText = "OK",
                    body = """{"data":{}}""",
                ),
            )
        assertEquals(SHELL_PROTOCOL_VERSION, response.getInt("v"))
        assertEquals("http.response", response.getString("type"))
        assertEquals(200, response.getInt("status"))
        assertEquals("OK", response.getString("statusText"))

        val error =
            JSONObject(
                encodeHttpError(
                    requestId = "http-2",
                    kind = ShellNetworkErrorKind.POLICY,
                    message = "blocked",
                ),
            )
        assertEquals("http.error", error.getString("type"))
        assertEquals("policy", error.getString("kind"))

        val opened = JSONObject(encodeStreamOpened("stream-1"))
        assertEquals("stream.opened", opened.getString("type"))
        val data = JSONObject(encodeStreamData("stream-1", """{"type":"quote"}"""))
        assertEquals("stream.data", data.getString("type"))
        assertEquals("""{"type":"quote"}""", data.getString("data"))
        val streamError = JSONObject(encodeStreamError("stream-1", "SSE connection ended"))
        assertEquals("stream.error", streamError.getString("type"))
    }
}
