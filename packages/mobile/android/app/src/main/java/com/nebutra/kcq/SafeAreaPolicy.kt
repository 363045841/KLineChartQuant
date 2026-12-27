/**
 * 宿主安全区策略：把系统栏、刘海与输入法 inset 合并成 WebView 内容视口的唯一 padding。
 */
package com.nebutra.kcq

import androidx.core.graphics.Insets

/**
 * 计算 Android 外壳为 WebView 预留的安全区。
 *
 * 系统栏与刘海已由调用方合并为单份方向 inset，左右上直接沿用；底部取安全区与 IME 的较大值，
 * 保证键盘弹出时 WebView 内容视口同步收缩。调用方应用 padding 后必须消费原始 insets。
 *
 * @param systemBarsAndCutout 合并后的系统栏与刘海 inset
 * @param imeBottom 输入法底部 inset
 * @return 宿主唯一的安全区 padding
 */
internal fun resolveSafeAreaPadding(
    systemBarsAndCutout: Insets,
    imeBottom: Int,
): Insets =
    Insets.of(
        systemBarsAndCutout.left,
        systemBarsAndCutout.top,
        systemBarsAndCutout.right,
        maxOf(systemBarsAndCutout.bottom, imeBottom),
    )
