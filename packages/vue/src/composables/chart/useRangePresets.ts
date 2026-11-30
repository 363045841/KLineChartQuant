/** 左下栏时间范围按钮：桥接可用性和高亮，并屏蔽重复点击。 */

import {
  type ChartController,
  ChartDataViewId,
  type RangePreset,
} from '@363045841yyt/klinechart-core/controllers'
import type { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import { type ComputedRef, computed, type Ref, shallowRef } from 'vue'
import { useControllerSignalValue } from './useControllerSignal.js'

/** 时间范围按钮只读取编排所需的信号与命令。 */
export type RangePresetsController = Pick<
  ChartController,
  'activeRangePreset' | 'chartMode' | 'symbols' | 'applyRangePreset'
>

/** 一次点击的完整流程。 */
export function useRangePresets(
  controller: Readonly<Ref<RangePresetsController | null>>,
  supportedPeriods: () => readonly KLinePeriod[],
) {
  /** 正在执行的预置；同排按钮在此期间禁点，避免并发定位。 */
  const pending = shallowRef(false)
  /** 当前可见窗口命中的预置；由 Core 派生，平移缩放后自动熄灭。 */
  const active = useControllerSignalValue(
    controller,
    (chart) => chart.activeRangePreset,
    (value) => value,
    () => null,
  )
  /** 分时与五日分时不支持范围预置，整排置灰。 */
  const enabled = useControllerSignalValue(
    controller,
    (chart) => chart.chartMode,
    (view) => view === ChartDataViewId.KLine,
    () => false,
  )
  /** 没有主品种时没有可定位的数据。 */
  const hasSymbol = useControllerSignalValue(
    controller,
    (chart) => chart.symbols,
    (symbols) => symbols.length > 0,
    () => false,
  )
  const disabled: ComputedRef<boolean> = computed(
    () => !enabled.value || !hasSymbol.value || pending.value,
  )

  /**
   * 应用一个预置。
   *
   * @param preset 目标范围
   */
  async function apply(preset: RangePreset): Promise<void> {
    const chart = controller.value
    if (!chart || disabled.value) return
    pending.value = true
    try {
      await chart.applyRangePreset(preset, supportedPeriods())
    } finally {
      pending.value = false
    }
  }

  return { active, disabled, apply }
}
