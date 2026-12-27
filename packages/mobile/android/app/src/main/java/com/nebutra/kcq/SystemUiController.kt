/**
 * 系统栏显隐控制：全屏状态只通过窗口 controller 切换 systemBars。
 */
package com.nebutra.kcq

import android.view.Window
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

/**
 * 封装沉浸式系统栏控制，供 Activity 在生命周期与全屏命令中统一调用。
 *
 * @param window 当前 Activity 窗口
 */
internal class SystemUiController(
    private val window: Window,
) {
    /**
     * 应用系统栏可见性；全屏隐藏系统栏，退出恢复，并始终允许边缘滑动临时唤出。
     *
     * @param fullscreen 是否处于全屏沉浸模式
     */
    fun apply(fullscreen: Boolean) {
        val controller = WindowInsetsControllerCompat(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (fullscreen) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
    }
}
