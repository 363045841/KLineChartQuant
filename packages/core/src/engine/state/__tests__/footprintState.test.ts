/** 足迹状态：能力、需求、档位与渲染投影的单一推导源。 */
import { describe, expect, it } from 'vitest'
import { FOOTPRINT_ROW_MODES, FOOTPRINT_TEXT_MODES } from '@/components/footprint/types.js'
import { SERIES_SELECTION_KIND, type BarsSelection } from '@/data/buffer/seriesSelection.js'
import type { FootprintBar } from '@/data/footprint/types.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import { ACTIVE_BUFFER_KIND, createDataState } from '../dataState.js'
import { createFootprintState } from '../footprintState.js'
import type { ChartSettings } from '@/foundation/config/chartSettings.js'
import { asReadonlySignal, createSignal } from '@/foundation/reactivity/signal.js'
import { ChartDataViewId, type ChartDataView } from '@/foundation/types/chartView.js'
import type { KLineData } from '@/foundation/types/price.js'

const instrument: InstrumentDescriptor = {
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

const selection: BarsSelection = {
  kind: SERIES_SELECTION_KIND.bars,
  instrumentKey: 'BTCUSDT',
  source: 'fixture',
  period: '1',
  adjustment: 'none',
  barAggregation: 'original',
}

function makeBars(base: number, count = 3): ReadonlyArray<KLineData> {
  return Array.from({ length: count }, (_, index) => ({
    timestamp: base + index * 60_000,
    open: 1,
    high: 2,
    low: 0.5,
    close: 1.5,
  }))
}

function wireBar(timestamp: number): FootprintBar {
  return {
    timestamp,
    from: timestamp,
    to: timestamp + 60_000,
    cells: [
      { tier: 10, price: '100', bid: '1', ask: '2', bidTurnover: '10', askTurnover: '20' },
    ],
  }
}

function createHarness() {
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
  function publishBars(bars: ReadonlyArray<KLineData>, descriptor = instrument): void {
    dataState.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection,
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
  return { dataState, settings, dataView, visibleRange, state, publishBars, enableFootprint }
}

describe('createFootprintState', () => {
  it('only becomes active when footprint mode and capability are both present', () => {
    const h = createHarness()
    h.publishBars(makeBars(Date.now() - 10 * 86_400_000))
    h.visibleRange.set({ start: 0, end: 3 })
    expect(h.state.readonly.demand.peek().kind).toBe('inactive')

    h.enableFootprint()
    expect(h.state.readonly.supported.peek()).toBe(true)
    expect(h.state.readonly.enabled.peek()).toBe(true)
    expect(h.state.readonly.demand.peek().kind).toBe('active')

    const unsupported = createHarness()
    unsupported.publishBars(makeBars(Date.now() - 10 * 86_400_000), {
      ...instrument,
      capabilities: {},
    })
    unsupported.enableFootprint()
    expect(unsupported.state.readonly.supported.peek()).toBe(false)
    expect(unsupported.state.readonly.demand.peek().kind).toBe('unsupported')

    const pending = createHarness()
    pending.enableFootprint()
    expect(pending.state.readonly.demand.peek().kind).toBe('pending')
    pending.publishBars(makeBars(Date.now() - 10 * 86_400_000))
    expect(pending.state.readonly.demand.peek().kind).toBe('active')
  })

  it('derives visible ranges and the live boundary from the chart state', () => {
    const h = createHarness()
    const now = Date.now()
    const base = now - 150_000
    h.publishBars(makeBars(base))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })

    const demand = h.state.readonly.demand.peek()
    expect(demand.kind).toBe('active')
    if (demand.kind !== 'active') return
    expect(demand.rowSize).toBe('1')
    expect(demand.ranges).toEqual([
      { from: base, to: base + 60_000 },
      { from: base + 60_000, to: base + 120_000 },
    ])
    expect(demand.live).toEqual({ from: base + 120_000, to: base + 180_000 })
  })

  it('pins the fitted row size until the fit inputs change', () => {
    const h = createHarness()
    h.settings.set({
      ...h.settings.peek(),
      footprintRowMode: FOOTPRINT_ROW_MODES.AverageRange,
      footprintRowPeriod: 1,
      footprintTargetRows: 2,
    })
    const base = Date.now() - 10 * 86_400_000
    h.publishBars(makeBars(base, 3))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })

    const first = h.state.readonly.demand.peek()
    expect(first.kind).toBe('active')
    if (first.kind !== 'active') return
    expect(first.rowSize).toBe('0.8')

    // 新 K 线改变振幅样本，但序列身份与档位保持固定，旧桶不会被清空。
    h.publishBars([
      ...makeBars(base, 3),
      { timestamp: base + 180_000, open: 1, high: 10, low: 0.5, close: 2 },
    ])
    const appended = h.state.readonly.demand.peek()
    expect(appended.kind).toBe('active')
    if (appended.kind !== 'active') return
    expect(appended.rowSize).toBe('0.8')
    expect(appended.seriesKey).toBe(first.seriesKey)

    // 显式分行参数变化才重新拟合。
    h.settings.set({ ...h.settings.peek(), footprintTargetRows: 4 })
    const refitted = h.state.readonly.demand.peek()
    expect(refitted.kind).toBe('active')
    if (refitted.kind !== 'active') return
    expect(refitted.rowSize).toBe('0.4')
    expect(refitted.seriesKey).not.toBe(first.seriesKey)
  })

  it('projects the snapshot with the selected metric and text mode', () => {
    const h = createHarness()
    const base = Date.now() - 10 * 86_400_000
    h.publishBars(makeBars(base))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })
    h.state.actions.setSnapshot({ revision: 1, bars: new Map([[base, wireBar(base)]]) })

    const volume = h.state.readonly.renderState.peek()
    expect(volume?.textMode).toBe(FOOTPRINT_TEXT_MODES.BidAsk)
    expect(volume?.series.bars[0]?.cells[0]?.ask).toBe('2')

    h.settings.set({ ...h.settings.peek(), footprintMetric: 'turnover' })
    const turnover = h.state.readonly.renderState.peek()
    expect(turnover?.series.bars[0]?.cells[0]?.ask).toBe('20')
  })
})
