/**
 * 宿主安全区策略：把系统栏、刘海与输入法 inset 合并为 WebView 内容视口的唯一 padding。
 */
package com.nebutra.kcq

import androidx.core.graphics.Insets

/**
 * 计算当前窗口模式下 WebView 应预留的安全区。
 *
 * 普通模式合并系统栏与刘海；全屏模式隐藏系统栏，只保留刘海与 IME，
 * 避免用户从边缘临时滑出系统栏时挤压图表布局。底部取基础安全区与 IME 的较大值。
 *
 * @param systemBars 系统栏 inset
 * @param displayCutout 刘海/挖孔 inset
 * @param imeBottom 输入法底部 inset
 * @param fullscreen 是否处于全屏沉浸模式
 * @return 根容器唯一的安全区 padding
 */
internal fun resolveSafeAreaPadding(
    systemBars: Insets,
    displayCutout: Insets,
    imeBottom: Int,
    fullscreen: Boolean,
): Insets {
    val base =
        if (fullscreen) {
            displayCutout
        } else {
            Insets.of(
                maxOf(systemBars.left, displayCutout.left),
                maxOf(systemBars.top, displayCutout.top),
                maxOf(systemBars.right, displayCutout.right),
                maxOf(systemBars.bottom, displayCutout.bottom),
            )
        }
    return Insets.of(base.left, base.top, base.right, maxOf(base.bottom, imeBottom))
}
