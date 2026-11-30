/**
 * 时间范围按钮的最小控制器：只提供信号与命令 spy，不复制周期推导或定位逻辑。
 *
 * 类型由 `RangePresetsController` 收口；编排新增依赖时这里必须显式补齐。
 */
import type { SymbolSpec } from '@363045841yyt/klinechart-core'
import type { ChartController, RangePreset } from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import type { KLineData } from '@363045841yyt/klinechart-core/types/price'
import { vi } from 'vitest'
import type { RangePresetsController } from '../useRangePresets'

export function createRangePresetsController() {
  const symbols = createSignal<ReadonlyArray<SymbolSpec>>([])
  const data = createSignal<ReadonlyArray<KLineData>>([])
  const activeRangePreset = createSignal<RangePreset | null>(null)
  const chartMode = createSignal<ReturnType<ChartController['chartMode']['peek']>>('kline')
  const ensureCoverageFrom = vi.fn(async () => 'covered' as const)
  const frameTimeRange = vi.fn()
  const getPresetWindow = vi.fn((preset: string) =>
    preset === 'ALL' ? { from: 1, to: 9 } : { from: 1_000, to: 2_000 },
  )
  const controller = {
    symbols,
    activeRangePreset,
    chartMode,
    ensureCoverageFrom,
    frameTimeRange,
    getPresetWindow,
    setPrimaryMarket: vi.fn(async (spec: SymbolSpec | null) => {
      symbols.set(spec ? [spec] : [])
    }),
    getData: () => data.peek(),
  } satisfies RangePresetsController
  return { ...controller, data }
}
