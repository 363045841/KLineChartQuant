/** 足迹控制器：状态需求驱动、历史优先、当前 bar 让位与生命周期。 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FOOTPRINT_ROW_MODES } from '@/components/footprint/types.js'
import { SERIES_SELECTION_KIND, type BarsSelection } from '@/data/buffer/seriesSelection.js'
import type { FootprintBar, FootprintRange, FootprintSnapshot } from '@/data/footprint/types.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import type { FootprintSeriesHandle } from '@/data/service/index.js'
import { ACTIVE_BUFFER_KIND, createDataState } from '@/engine/state/dataState.js'
import { createFootprintState } from '@/engine/state/footprintState.js'
import type { ChartSettings } from '@/foundation/config/chartSettings.js'
import { asReadonlySignal, createSignal } from '@/foundation/reactivity/signal.js'
import { ChartDataViewId, type ChartDataView } from '@/foundation/types/chartView.js'
import type { KLineData } from '@/foundation/types/price.js'
import { createFootprintController, type FootprintDataPort } from '../footprintController.js'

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

/** 生成连续 1 分钟 K 线；固定行高模式不依赖振幅。 */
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

/** 让调度循环把已排队的微任务跑完；不推进定时器。 */
async function flush(): Promise<void> {
  for (let index = 0; index < 20; index++) await Promise.resolve()
}

/** 真实状态 + 真实控制器 + 可控数据入口。 */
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

  const covered = new Set<number>()
  const loads: FootprintRange[][] = []
  const refreshes: FootprintRange[] = []
  const created: string[] = []
  const snapshot = createSignal<FootprintSnapshot>({ revision: 0, bars: new Map() })
  let gate: Promise<void> | null = null
  let releaseGate: (() => void) | null = null
  const handle: FootprintSeriesHandle = {
    snapshot: asReadonlySignal(snapshot),
    load: async (ranges) => {
      loads.push([...ranges])
      if (gate !== null) await gate
      for (const range of ranges) covered.add(range.from)
    },
    refresh: async (range) => {
      refreshes.push(range)
    },
    has: (timestamp) => covered.has(timestamp),
    dispose: () => {},
  }
  const data: FootprintDataPort = {
    footprint: (_spec, options) => {
      created.push(options.rowSize)
      return handle
    },
  }
  const controller = createFootprintController({
    data,
    demand$: state.readonly.demand,
    setSnapshot: (value) => state.actions.setSnapshot(value),
    scheduleDraw: () => {},
  })

  function publishBars(bars: ReadonlyArray<KLineData>): void {
    dataState.actions.applyActiveBufferSnapshot({
      kind: ACTIVE_BUFFER_KIND.bars,
      selection,
      instrument,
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
  return {
    controller,
    state,
    settings,
    visibleRange,
    publishBars,
    enableFootprint,
    loads,
    refreshes,
    created,
    holdLoads(): void {
      gate = new Promise<void>((resolve) => {
        releaseGate = resolve
      })
    },
    releaseLoads(): void {
      releaseGate?.()
      releaseGate = null
      gate = null
    },
  }
}

afterEach(() => {
  vi.useRealTimers()
})

describe('FootprintController', () => {
  it('starts the first range immediately when footprint mode is enabled', async () => {
    const h = createHarness()
    const base = Date.now() - 10 * 86_400_000
    h.publishBars(makeBars(base))
    h.visibleRange.set({ start: 0, end: 3 })
    await flush()
    expect(h.loads).toHaveLength(0)

    h.enableFootprint()
    await flush()
    expect(h.loads).toEqual([
      [
        { from: base, to: base + 60_000 },
        { from: base + 60_000, to: base + 120_000 },
        { from: base + 120_000, to: base + 180_000 },
      ],
    ])
    expect(h.refreshes).toHaveLength(0)
    h.controller.dispose()
  })

  it('refreshes the live bar only after visible history is covered', async () => {
    const h = createHarness()
    const now = Date.now()
    const base = now - 150_000
    h.publishBars(makeBars(base))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })
    await flush()

    expect(h.loads[0]).toEqual([
      { from: base, to: base + 60_000 },
      { from: base + 60_000, to: base + 120_000 },
    ])
    const live = h.refreshes[0]
    expect(live?.from).toBe(base + 120_000)
    expect(live?.to).toBeGreaterThanOrEqual(base + 120_000)
    h.controller.dispose()
  })

  it('does not refresh the live bar while a history load is in flight', async () => {
    const h = createHarness()
    const now = Date.now()
    h.holdLoads()
    h.publishBars(makeBars(now - 150_000))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })
    await flush()
    expect(h.loads).toHaveLength(1)
    expect(h.refreshes).toHaveLength(0)

    h.releaseLoads()
    await flush()
    expect(h.refreshes).toHaveLength(1)
    h.controller.dispose()
  })

  it('continues from the left when the viewport moves right', async () => {
    const h = createHarness()
    const base = Date.now() - 10 * 86_400_000
    h.publishBars(makeBars(base, 5))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 2 })
    await flush()
    expect(h.loads[0]).toEqual([
      { from: base, to: base + 60_000 },
      { from: base + 60_000, to: base + 120_000 },
    ])

    h.visibleRange.set({ start: 2, end: 5 })
    await flush()
    expect(h.loads[1]).toEqual([
      { from: base + 120_000, to: base + 180_000 },
      { from: base + 180_000, to: base + 240_000 },
      { from: base + 240_000, to: base + 300_000 },
    ])
    h.controller.dispose()
  })

  it('keeps the series when a new bar arrives and loads only the new range', async () => {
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
    await flush()
    expect(h.created).toEqual(['0.8'])
    expect(h.loads).toHaveLength(1)

    h.publishBars([
      ...makeBars(base, 3),
      { timestamp: base + 180_000, open: 1, high: 10, low: 0.5, close: 2 },
    ])
    h.visibleRange.set({ start: 0, end: 4 })
    await flush()

    // 振幅变化不再重建序列，只补新增的可见 bar，旧桶保持可用。
    expect(h.created).toEqual(['0.8'])
    expect(h.loads[1]).toEqual([{ from: base + 180_000, to: base + 240_000 }])
    h.controller.dispose()
  })

  it('rebuilds the series only when the row size changes', async () => {
    const h = createHarness()
    h.publishBars(makeBars(Date.now() - 10 * 86_400_000))
    h.enableFootprint()
    expect(h.created).toEqual(['1'])

    h.settings.set({ ...h.settings.peek(), footprintMetric: 'turnover' })
    expect(h.created).toEqual(['1'])
    await flush()

    h.settings.set({ ...h.settings.peek(), footprintTicksPerRow: 20 })
    expect(h.created).toEqual(['1', '2'])
    h.controller.dispose()
  })

  it('projects buckets into the render state', async () => {
    const h = createHarness()
    const base = Date.now() - 10 * 86_400_000
    h.publishBars(makeBars(base))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })
    await flush()
    h.state.actions.setSnapshot({ revision: 1, bars: new Map([[base, wireBar(base)]]) })

    const render = h.state.readonly.renderState.peek()
    expect(render?.series.bars[0]?.cells[0]?.ask).toBe('2')
    expect(render?.series.bars[1]).toBeUndefined()
    h.controller.dispose()
  })

  it('stops loading after dispose', async () => {
    const h = createHarness()
    h.publishBars(makeBars(Date.now() - 10 * 86_400_000))
    h.enableFootprint()
    h.visibleRange.set({ start: 0, end: 3 })
    await flush()
    const calls = h.loads.length
    h.controller.dispose()
    h.visibleRange.set({ start: 0, end: 3 })
    await flush()
    expect(h.loads).toHaveLength(calls)
  })
})
