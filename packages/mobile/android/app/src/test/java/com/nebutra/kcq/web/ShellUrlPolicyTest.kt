/** ShellUrlPolicy 的纯逻辑单元测试：内部资产放行，外链与不安全协议拦截。 */
package com.nebutra.kcq.web

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ShellUrlPolicyTest {
    /** 本地安全来源应视为内部页面。 */
    @Test
    fun acceptsLocalAssetHttpsUrl() {
        assertTrue(ShellUrlPolicy.isInternal("https", ShellUrlPolicy.ASSET_AUTHORITY))
        assertTrue(ShellUrlPolicy.isInternal("HTTPS", "APPASSETS.ANDROIDPLATFORM.NET"))
    }

    /** 外站、明文协议和缺失字段都应交给外部或拒绝加载。 */
    @Test
    fun rejectsExternalAndUnsafeUrls() {
        assertFalse(ShellUrlPolicy.isInternal("http", ShellUrlPolicy.ASSET_AUTHORITY))
        assertFalse(ShellUrlPolicy.isInternal("https", "example.com"))
        assertFalse(ShellUrlPolicy.isInternal("file", ShellUrlPolicy.ASSET_AUTHORITY))
        assertFalse(ShellUrlPolicy.isInternal(null, ShellUrlPolicy.ASSET_AUTHORITY))
        assertFalse(ShellUrlPolicy.isInternal("https", null))
    }
}
