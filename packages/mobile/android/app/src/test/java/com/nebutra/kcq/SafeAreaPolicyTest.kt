/** 宿主安全区策略单元测试：普通模式合并系统栏与刘海，全屏模式只保留刘海与 IME。 */
package com.nebutra.kcq

import androidx.core.graphics.Insets
import org.junit.Assert.assertEquals
import org.junit.Test

class SafeAreaPolicyTest {
    /** 普通模式合并系统栏与刘海，取每条边较大值，不被 IME 覆盖。 */
    @Test
    fun keepsSystemBarsAndCutoutWithoutKeyboard() {
        val systemBars = Insets.of(12, 90, 24, 48)
        val cutout = Insets.of(8, 120, 0, 0)

        assertEquals(
            Insets.of(12, 120, 24, 48),
            resolveSafeAreaPadding(systemBars, cutout, imeBottom = 0, fullscreen = false),
        )
    }

    /** 键盘弹出时底部取安全区与 IME 的较大值，内容视口随键盘收缩。 */
    @Test
    fun usesLargerBottomBetweenSafeAreaAndIme() {
        val systemBars = Insets.of(0, 90, 0, 48)
        val noCutout = Insets.NONE

        assertEquals(
            Insets.of(0, 90, 0, 960),
            resolveSafeAreaPadding(systemBars, noCutout, imeBottom = 960, fullscreen = false),
        )
        assertEquals(
            Insets.of(0, 90, 0, 48),
            resolveSafeAreaPadding(systemBars, noCutout, imeBottom = 24, fullscreen = false),
        )
    }

    /** 全屏忽略系统栏（包括临时唤出的系统栏），只保留刘海与 IME。 */
    @Test
    fun fullscreenKeepsCutoutAndImeOnly() {
        val systemBars = Insets.of(0, 90, 0, 48)
        val cutout = Insets.of(16, 96, 0, 32)

        assertEquals(
            Insets.of(16, 96, 0, 32),
            resolveSafeAreaPadding(systemBars, cutout, imeBottom = 0, fullscreen = true),
        )
        assertEquals(
            Insets.of(16, 96, 0, 960),
            resolveSafeAreaPadding(systemBars, cutout, imeBottom = 960, fullscreen = true),
        )
        assertEquals(
            Insets.NONE,
            resolveSafeAreaPadding(systemBars, Insets.NONE, imeBottom = 0, fullscreen = true),
        )
    }
}
