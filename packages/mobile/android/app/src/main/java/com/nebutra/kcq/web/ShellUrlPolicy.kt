/**
 * WebView 导航策略：只把本地 appassets 来源视为内部页面，其余链接交给系统浏览器。
 *
 * 拆成纯 Kotlin 判断便于单元测试覆盖，不依赖 Android framework 的 Uri 实现。
 */
package com.nebutra.kcq.web

object ShellUrlPolicy {
    /** WebViewAssetLoader 默认的本地安全来源主机名。 */
    const val ASSET_AUTHORITY = "appassets.androidplatform.net"

    /**
     * 判断链接是否属于本地 web 产物。
     *
     * @param scheme 链接协议（例如 https）
     * @param authority 链接主机名（含可选端口）
     * @return 同源 https 本地资源返回 true，其余需要交给外部处理
     */
    fun isInternal(
        scheme: String?,
        authority: String?,
    ): Boolean = scheme.equals("https", ignoreCase = true) && authority.equals(ASSET_AUTHORITY, ignoreCase = true)
}
