/** 宿主安全区策略单元测试：确认系统栏、刘海与输入法只折算为一份 WebView 安全视口。 */
package com.nebutra.kcq

import androidx.core.graphics.Insets
import org.junit.Assert.assertEquals
import org.junit.Test

class SafeAreaPolicyTest {
    /** 安全区沿用系统栏与刘海的四个方向，不被 IME 覆盖。 */
    @Test
    fun keepsSystemBarsAndCutoutWithoutKeyboard() {
        val safeArea = Insets.of(12, 90, 24, 48)

        assertEquals(safeArea, resolveSafeAreaPadding(safeArea, imeBottom = 0))
    }

    /** 键盘弹出时底部取安全区与 IME 的较大值，内容视口随键盘收缩。 */
    @Test
    fun usesLargerBottomBetweenSystemBarsAndIme() {
        val safeArea = Insets.of(0, 90, 0, 48)

        assertEquals(
            Insets.of(0, 90, 0, 960),
            resolveSafeAreaPadding(safeArea, imeBottom = 960),
        )
        assertEquals(
            Insets.of(0, 90, 0, 48),
            resolveSafeAreaPadding(safeArea, imeBottom = 24),
        )
    }
}
