/**
 * SSE 行解析器：只把 data 字段累积成事件负载，空闲行触发分发，其余字段与注释忽略。
 */
package com.nebutra.kcq

internal class SseEventParser {
    private val data = StringBuilder()
    private var hasData = false

    /**
     * 消费一行 SSE 文本。
     *
     * @param line 已去掉行尾换行符的一行文本
     * @return 空行且存在 data 字段时返回完整事件负载，否则返回 null
     */
    fun feed(line: String): String? {
        if (line.isEmpty()) {
            if (!hasData) return null
            val event = data.toString()
            data.setLength(0)
            hasData = false
            return event
        }
        if (line.startsWith(":")) return null
        val colon = line.indexOf(':')
        val field = if (colon < 0) line else line.substring(0, colon)
        if (field != "data") return null
        var value = if (colon < 0) "" else line.substring(colon + 1)
        if (value.startsWith(" ")) value = value.substring(1)
        if (hasData) data.append('\n')
        data.append(value)
        hasData = true
        return null
    }
}
