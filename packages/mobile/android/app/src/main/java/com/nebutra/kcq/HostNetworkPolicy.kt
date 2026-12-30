/**
 * 宿主网络策略：HTTP 只允许本地网络地址，HTTPS 放行；拒绝凭据与非法端口。
 */
package com.nebutra.kcq

import java.net.URI
import java.net.URISyntaxException

internal object HostNetworkPolicy {
    /**
     * 校验 Web 请求的目标地址。
     *
     * 明文 HTTP 仅允许回环、私网、链路本地、CGNAT 的 IPv4/IPv6 地址以及 localhost / .local 主机，
     * 避免宿主代发成为任意明文出站通道；HTTPS 由系统校验证书，不受局域网限制。
     *
     * @param url 待请求的完整 URL
     * @return 允许返回 null，否则返回拒绝原因
     */
    fun validate(url: String): String? {
        val uri =
            try {
                URI(url)
            } catch (_: URISyntaxException) {
                return "Invalid URL"
            }
        val scheme = uri.scheme?.lowercase() ?: return "URL scheme is missing"
        if (scheme != "http" && scheme != "https") return "Unsupported URL scheme: $scheme"
        if (uri.rawUserInfo != null) return "URL credentials are not allowed"
        val host = uri.host?.let(::normalizeHost)
        if (host.isNullOrEmpty()) return "URL host is missing"
        val port = uri.port
        if (port != -1 && port !in 1..65535) return "URL port is invalid"
        if (scheme == "https") return null
        return if (isLocalHost(host)) null else "HTTP connections are only allowed to local network hosts"
    }

    /** 去掉 IPv6 方括号与域名尾点，统一小写后交给分类逻辑。 */
    private fun normalizeHost(host: String): String {
        val trimmed =
            if (host.startsWith("[") && host.endsWith("]")) {
                host.substring(1, host.length - 1)
            } else {
                host
            }
        return trimmed.lowercase().trimEnd('.')
    }

    /** 判断主机字符串是否属于本机或局域网；不做 DNS 解析，避免策略校验阻塞主线程。 */
    private fun isLocalHost(host: String): Boolean {
        if (host == "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) {
            return true
        }
        val ipv4 = parseIpv4(host)
        if (ipv4 != null) {
            val first = ipv4.first
            val second = ipv4.second
            return when {
                first == 127 -> true
                first == 10 -> true
                first == 172 && second in 16..31 -> true
                first == 192 && second == 168 -> true
                first == 169 && second == 254 -> true
                first == 100 && second in 64..127 -> true
                else -> false
            }
        }
        return isLocalIpv6(host)
    }

    /** 解析严格点分十进制 IPv4；非法格式返回 null，不猜测省略写法。 */
    private fun parseIpv4(host: String): Pair<Int, Int>? {
        val parts = host.split('.')
        if (parts.size != 4) return null
        val octets =
            parts.map { part ->
                if (part.isEmpty() || !part.all(Char::isDigit)) return null
                val value = part.toIntOrNull() ?: return null
                if (value !in 0..255) return null
                value
            }
        return octets[0] to octets[1]
    }

    /** 判断 IPv6 是否回环、唯一本地地址或链路本地地址。 */
    private fun isLocalIpv6(host: String): Boolean {
        if (!host.contains(':')) return false
        val address = host.substringBefore('%')
        if (address == "::1") return true
        val first = address.substringBefore(':').toIntOrNull(16) ?: return false
        return (first and 0xffc0) == 0xfe80 || (first and 0xfe00) == 0xfc00
    }
}
