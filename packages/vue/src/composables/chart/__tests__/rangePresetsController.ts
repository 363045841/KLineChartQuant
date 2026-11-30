/**
 * 时间范围按钮的最小控制器：只提供信号与命令 spy，不复制周期推导或定位逻辑。
 *
 * 类型由 `RangePresetsController` 收口；编排新增依赖时这里必须显式补齐。
 */
import type { SymbolSpec } from '@363045841yyt/klinechart-core'
import type { ChartController, RangePreset } from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { vi } from 'vitest'
import type { RangePresetsController } from '../useRangePresets'

export function createRangePresetsController() {
  const symbols = createSignal<ReadonlyArray<SymbolSpec>>([])
  const activeRangePreset = createSignal<RangePreset | null>(null)
  const chartMode = createSignal<ReturnType<ChartController['chartMode']['peek']>>('kline')
  const controller = {
    symbols,
    activeRangePreset,
    chartMode,
    applyRangePreset: vi.fn<ChartController['applyRangePreset']>().mockResolvedValue(undefined),
  } satisfies RangePresetsController
  return controller
}
