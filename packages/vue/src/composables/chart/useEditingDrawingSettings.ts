/**
 * 图元设置阅读：声明由控制器按当前状态即时生成，其中「仅对数轴可用」的字段会按图元所在 Pane 的
 * 刻度类型灰显。因此轴配置也必须进入依赖；否则弹窗打开期间切换轴，灰显会停在打开那一刻。
 */
import type { AxisConfigMap, SettingsReading } from '@363045841yyt/klinechart-core'
import type { ReadonlySignal } from '@363045841yyt/klinechart-core/reactivity'
import type { ComputedRef, Ref } from 'vue'
import { computed } from 'vue'
import { useControllerSignal } from './useControllerSignal.js'

/** 没有可编辑图元时的空声明；常量复用，避免每次渲染产生新对象。 */
const EMPTY_READING: SettingsReading = { schema: { fields: [] }, values: {}, mixed: new Set() }

/** 轴配置缺省值；控制器为空时用于建立不会误触发的依赖。 */
const EMPTY_AXIS_CONFIGS: AxisConfigMap = {}

/** 图元设置读取所需的最小控制器契约：只要轴配置信号与设置读取入口。 */
export interface DrawingSettingsReader {
  readonly axisConfigs: ReadonlySignal<AxisConfigMap>
  getDrawingSettings(ids: ReadonlyArray<string>): SettingsReading
}

/**
 * 读取正在编辑图元的设置声明。
 *
 * @param controller - 控制器引用；为空时返回空声明
 * @param drawing - 正在编辑的图元引用；为空时返回空声明
 * @returns 随图元与轴配置变化重算的设置声明
 */
export function useEditingDrawingSettings(
  controller: Readonly<Ref<DrawingSettingsReader | null>>,
  drawing: Readonly<Ref<{ readonly id: string } | null>>,
): ComputedRef<SettingsReading> {
  const axisConfigs = useControllerSignal(
    controller,
    (ctrl) => ctrl.axisConfigs,
    () => EMPTY_AXIS_CONFIGS,
  )
  return computed(() => {
    const target = drawing.value
    const ctrl = controller.value
    // 读取轴状态只为建立依赖：门控结果仍由 Core 计算，Vue 侧不保存第二份判定。
    void axisConfigs.value
    if (target === null || ctrl === null) return EMPTY_READING
    return ctrl.getDrawingSettings([target.id])
  })
}
