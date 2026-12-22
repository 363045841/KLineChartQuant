/**
 * 图元设置读取：声明与轴可用性由 Core 生成，刷新来源由 Core 派生的 drawingSettingsKey 统一收口。
 * Vue 只订阅这一份来源并重读设置，不再自行枚举轴配置或显示范围信号。
 */
import {
  EMPTY_SETTINGS_READING,
  type SettingsReading,
} from '@363045841yyt/klinechart-core'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import type { ComputedRef, Ref } from 'vue'
import { computed } from 'vue'
import { useControllerSignal } from './useControllerSignal.js'

/** 图元设置读取所需的最小控制器契约；复用公开控制器成员，不另造字段。 */
export type DrawingSettingsReader = Pick<
  ChartController,
  'drawingSettingsKey' | 'getDrawingSettings'
>

/**
 * 读取正在编辑图元的设置声明。
 *
 * @param controller - 控制器引用；为空时返回共享空声明
 * @param drawing - 正在编辑的图元引用；为空时返回共享空声明
 * @returns 随 Core 设置来源变化重算的设置声明
 */
export function useEditingDrawingSettings(
  controller: Readonly<Ref<DrawingSettingsReader | null>>,
  drawing: Readonly<Ref<{ readonly id: string } | null>>,
): ComputedRef<SettingsReading> {
  const settingsKey = useControllerSignal(
    controller,
    (ctrl) => ctrl.drawingSettingsKey,
    () => '',
  )
  return computed(() => {
    const target = drawing.value
    const ctrl = controller.value
    // 订阅 Core 派生的设置来源；门控与依赖收集都在 Core。
    void settingsKey.value
    if (target === null || ctrl === null) return EMPTY_SETTINGS_READING
    return ctrl.getDrawingSettings([target.id])
  })
}
