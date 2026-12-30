/** 宿主网络策略单元测试：明文只放行本地网络地址，HTTPS 与合法端口放行。 */
package com.nebutra.kcq

import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

class HostNetworkPolicyTest {
    @Test
    fun allowsLocalHttpAndHttpsUrls() {
        val allowed =
            listOf(
                "http://127.0.0.1:8080/api/v2/market-data/sources/gotdx/probe",
                "http://localhost:8080",
                "http://my-pc.local:8080",
                "http://192.168.10.5:8080",
                "http://10.0.0.1",
                "http://172.16.5.4:9000",
                "http://172.31.5.4:9000",
                "http://169.254.1.1",
                "http://100.64.1.1",
                "http://[::1]:8080",
                "http://[fd00::1]:8080",
                "http://[fe80::1]:8080",
                "https://example.com/api",
                "https://8.8.8.8/api",
            )
        for (url in allowed) {
            assertNull(url, HostNetworkPolicy.validate(url))
        }
    }

    @Test
    fun rejectsPublicHttpUnsafeSchemesAndMalformedUrls() {
        val rejected =
            listOf(
                "http://example.com/api",
                "http://8.8.8.8/api",
                "http://172.32.0.1",
                "http://192.168.1.999",
                "http://[2400::1]:8080",
                "http://user:password@192.168.1.1",
                "ftp://192.168.1.1",
                "file:///tmp/data",
                "not a url",
                "http:///missing-host",
                "http://192.168.1.1:70000",
            )
        for (url in rejected) {
            assertNotNull(url, HostNetworkPolicy.validate(url))
        }
    }
}
