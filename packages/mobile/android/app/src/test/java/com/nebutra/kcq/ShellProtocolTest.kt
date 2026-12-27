/** 宿主桥协议单元测试：严格校验版本与字段，并验证状态快照编码。 */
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
            parseShellInboundMessage("""{"v":1,"type":"ready"}"""),
        )
        assertEquals(
            ShellInboundMessage.SetFullscreen(enabled = true, requestId = "req-1"),
            parseShellInboundMessage(
                """{"v":1,"type":"fullscreen.set","requestId":"req-1","enabled":true}""",
            ),
        )
    }

    @Test
    fun rejectsMalformedOrUnsupportedMessages() {
        assertNull(parseShellInboundMessage("not-json"))
        assertNull(parseShellInboundMessage("[]"))
        assertNull(parseShellInboundMessage("""{"v":2,"type":"ready"}"""))
        assertNull(parseShellInboundMessage("""{"v":"1","type":"ready"}"""))
        assertNull(parseShellInboundMessage("""{"v":1,"type":"fullscreen.set","requestId":"x"}"""))
        assertNull(
            parseShellInboundMessage(
                """{"v":1,"type":"fullscreen.set","requestId":"","enabled":true}""",
            ),
        )
        assertNull(
            parseShellInboundMessage(
                """{"v":1,"type":"fullscreen.set","requestId":"x","enabled":"true"}""",
            ),
        )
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
}
