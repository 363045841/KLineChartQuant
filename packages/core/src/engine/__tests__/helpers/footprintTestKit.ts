/** 足迹测试共享夹具：品种、K 线、状态模块与需求读取，避免各层测试重复构造。 */
import { SERIES_SELECTION_KIND, type BarsSelection } from '@/data/buffer/seriesSelection.js'
import type { FootprintBar } from '@/data/footprint/types.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import { ACTIVE_BUFFER_KIND, createDataState } from '@/engine/state/dataState.js'
import {
  createFootprintState,
  type FootprintDemand,
  type FootprintStateModule,
} from '@/engine/state/footprintState.js'
import type { ChartSettings } from '@/foundation/config/chartSettings.js'
import { asReadonlySignal, createSignal } from '@/foundation/reactivity/signal.js'
import { ChartDataViewId, type ChartDataView } from '@/foundation/types/chartView.js'
import type { KLineData } from '@/foundation/types/price.js'

/** 测试统一使用的已收盘基准；足够旧，不会被误判成当前 bar。 */
export const OLD_BASE = Date.now() - 10 * 86_400_000

export const testInstrument: InstrumentDescriptor = {
  id: 'fixture:spot:BTCUSDT',
  source: 'fixture',
  symbol: 'BTCUSDT',
  name: 'BTCUSDT',
  instrumentType: 'crypto',
  exchange: 'BINANCE',
  tickSize: 0.1,
  providerRef: {},
  capabilities: { footprint: { history: true, live: true } },
}

export const testSelection: BarsSelection = {
  kind: SERIES_SELECTION_KIND.bars,
  instrumentKey: 'BTCUSDT',
  source: 'fixture',
  period: '1',
  adjustment: 'none',
  barAggregation: 'original',
}

/** 生成连续 1 分钟 K 线。 */
export function makeBars(base: number, count = 3): ReadonlyArray<KLineData> {
  return Array.from({ length: count }, (_, index) => ({
    timestamp: base + index * 60_000,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
  }))
}

/** 构造一根 wire 足迹 bar；tier 保持字符串，与协议一致。 */
export function wireBar(timestamp: number): FootprintBar {
  return {
    timestamp,
    cells: [
      { tier: '10', price: '100', bid: '1', ask: '2', bidTurnover: '10', askTurnover: '20' },
    ],
  }
}

/** 创建真实状态与可发布行情的最小夹具。 */
export function createStateFixture() {
  const dataState = createDataState()
  const settings = createSignal<ChartSettings>({
    klineShape: 'candlestick',
    footprintRowMode: 'fixed',
    footprintTicksPerRow: 10,
    footprintMetric: 'volume',
  })
  const dataView = createSignal<ChartDataView>(ChartDataViewId.KLine)
  const visibleRange = createSignal({ start: 0, end: 0 })
  const state = createFootprintState({
    data: dataState,
    settings$: asReadonlySignal(settings),
    dataView$: asReadonlySignal(dataView),
    visibleRange$: asReadonlySignal(visibleRange),
  })

  /** 发布 K 线；传入 descriptor 可覆盖能力声明。 */
  function publishBars(
    bars: ReadonlyArray<KLineData>,
    descriptor: InstrumentDescriptor = testInstrument,
  ): void {
    dataState.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection: testSelection,
      instrument: descriptor,
      data: bars,
      loading: false,
      error: null,
      timezone: 'UTC',
      timeShareRange: null,
      timeSharePreClose: null,
    })
  }

  function enableFootprint(): void {
    settings.set({ ...settings.peek(), klineShape: 'footprint' })
  }

  function setVisible(start: number, end: number): void {
    visibleRange.set({ start, end })
  }

  return {
    dataState,
    settings,
    dataView,
    visibleRange,
    state,
    publishBars,
    enableFootprint,
    setVisible,
  }
}

/** 读取 active 需求；状态不是 active 时直接失败，测试无需重复类型收窄。 */
export function readActiveDemand(
  state: FootprintStateModule,
): Extract<FootprintDemand, { kind: 'active' }> {
  const demand = state.readonly.demand.peek()
  if (demand.kind !== 'active') {
    throw new Error(`expected active footprint demand, got ${demand.kind}`)
  }
  return demand
}
