/** SSE 行解析器单元测试：空行触发事件，多行 data 用换行拼接，注释与非 data 字段忽略。 */
package com.nebutra.kcq

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class SseEventParserTest {
    @Test
    fun assemblesDataEventsOnBlankLine() {
        val parser = SseEventParser()
        assertNull(parser.feed(": keep-alive"))
        assertNull(parser.feed("event: quote"))
        assertNull(parser.feed("data: {\"type\":"))
        assertNull(parser.feed("data: \"quote\"}"))
        assertEquals("{\"type\":\n\"quote\"}", parser.feed(""))
        assertNull(parser.feed(""))
        assertNull(parser.feed("data:no-space"))
        assertEquals("no-space", parser.feed(""))
    }
}
