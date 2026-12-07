/**
 * Agent 上下文投影测试：上下文只读取图表状态，不携带工具定义。
 */
import { describe, expect, it, vi } from 'vitest'
import type { IndicatorInstance } from '@/controllers/types'
import { SERIES_SELECTION_KIND } from '@/data/buffer/seriesSelection'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { makeSymbolSpec } from '@/engine/data/__tests__/helpers/symbolSpecFixture'
import type { DrawingObject } from '@/engine/drawing/index'
import { ACTIVE_BUFFER_KIND, createDataState } from '@/engine/state/dataState'
import { CHART_AGENT_ERROR_CODES } from '@/errors'
import { createSignal } from '@/foundation/reactivity/signal'
import type { KLineData } from '@/foundation/types/price'
import { createChartAgentController } from '../impl/chartAgentController'
import type { ChartAgentToolDeps } from '../types'

const TEST_INSTRUMENT = {
  id: 'fixture:spot:TEST',
  source: 'fixture',
  symbol: 'TEST',
  name: 'TEST',
  instrumentType: 'crypto',
  exchange: 'TEST',
  providerRef: {},
  capabilities: {},
} as const

const BAR_SELECTION = {
  kind: SERIES_SELECTION_KIND.bars,
  instrumentKey: 'TEST',
  source: 'fixture',
  period: 'D' as const,
  adjustment: 'none' as const,
  aggregation: 'original' as const,
}

/** 构造一段带日期的 K 线。 */
function createBars(): KLineData[] {
  return ['2026-09-01', '2026-09-02', '2026-09-03'].map((date) => {
    const timestamp = Date.parse(date)
    return { timestamp, open: 1, high: 2, low: 1, close: 2, volume: 100 }
  })
}

/** 空工具依赖；上下文投影不触碰工具。 */
function stubTools(): ChartAgentToolDeps {
  const unused = (): never => {
    throw new Error('not used')
  }
  return {
    indicators: {
      list: () => [],
      add: unused,
      read: unused,
      update: unused,
      move: unused,
      remove: unused,
      resolveDefinition: async () => null,
      series: unused,
    },
    drawings: {
      list: () => ({ timezone: 'UTC', period: 'D', drawings: [] }),
      create: unused,
      update: unused,
      remove: unused,
    },
    comparisons: {
      list: () => [],
      create: async () => unused(),
      setVisible: unused,
      remove: unused,
    },
    market: {
      listSources: () => [],
      lookup: async () => ({ content: '', summary: '' }),
      bars: async () => ({ content: '', summary: '' }),
      timeShare: async () => ({ content: '', summary: '' }),
    },
    scripts: {
      listReferenceTopics: () => [],
      readReference: unused,
      list: async () => [],
      listFolders: async () => [],
      read: async () => unused(),
      create: async () => unused(),
      update: async () => unused(),
      remove: async () => unused(),
    },
  }
}

/** 组装控制器；返回可写的状态信号以便逐项断言投影。 */
function createFixture() {
  const dataState = createDataState()
  const selectedRange = createSignal<{ from: number; to: number } | null>(null)
  const drawings = createSignal<ReadonlyArray<DrawingObject>>([])
  const selectedDrawingIds = createSignal<ReadonlyArray<string>>([])
  const replayCutoff = createSignal<number | null>(null)
  const formatChartBars = vi.fn(({ data }: { readonly data: ReadonlyArray<KLineData> }) =>
    data.map((bar) => String(bar.timestamp)).join(','),
  )
  const controller = createChartAgentController({
    activeBuffer: dataState.readonly.activeBuffer,
    currentSpec: createSignal<SymbolSpec | null>(
      makeSymbolSpec({
        symbol: 'BTCUSDT',
        market: 'crypto',
        exchange: 'BINANCE',
        name: 'BTCUSDT',
        instrumentType: 'crypto',
        period: 'D',
        adjust: 'none',
        source: 'fixture',
      }),
    ),
    selectedRange,
    drawings,
    selectedDrawingIds,
    replayCutoff,
    readPaneRow: (paneId) => (paneId === 'main' ? 0 : paneId === 'pane-a' ? 1 : null),
    formatAnchorTime: (timestamp) => `t:${timestamp}`,
    tools: stubTools(),
    marketDataTextFormatter: {
      formatBars: () => '',
      formatChartBars,
      formatInstrumentLookup: () => '',
      formatTimeShareDays: () => '',
    },
  })
  return {
    controller,
    dataState,
    selectedRange,
    drawings,
    selectedDrawingIds,
    replayCutoff,
    formatChartBars,
  }
}

/** 发布一段可读的 K 线快照。 */
function publishBars(dataState: ReturnType<typeof createDataState>, bars = createBars()): void {
  dataState.actions.applyActiveBufferSnapshot({
    kind: ACTIVE_BUFFER_KIND.bars,
    selection: BAR_SELECTION,
    instrument: TEST_INSTRUMENT,
    data: bars,
    loading: false,
    error: null,
    timezone: 'UTC',
    timeShareRange: null,
    timeSharePreClose: null,
  })
}

describe('chart agent context', () => {
  it('没有行情数据时投影为空，取上下文抛出可纠正错误', () => {
    const { controller } = createFixture()
    expect(controller.context()).toBeNull()
    expect(() => controller.getContext()).toThrow(
      expect.objectContaining({ code: CHART_AGENT_ERROR_CODES.NO_DATA }),
    )
  })

  it('投影标的、时区与当前选择', () => {
    const { controller, dataState } = createFixture()
    publishBars(dataState)
    const context = controller.getContext()
    expect(context).toEqual({
      symbol: 'BTCUSDT',
      symbolName: 'BTCUSDT',
      timezone: 'UTC',
      visibleRange: null,
      selectedKLineBars: null,
      drawingSelection: null,
    })
  })

  it('选定范围存在时附带已加载 K 线文本', () => {
    const { controller, dataState, selectedRange } = createFixture()
    const bars = createBars()
    publishBars(dataState, bars)
    selectedRange.set({ from: Date.parse('2026-09-01'), to: Date.parse('2026-09-03') })
    expect(controller.getContext().selectedKLineBars).toBe(
      bars.map((bar) => String(bar.timestamp)).join(','),
    )
  })

  it('历史回放激活时严格截断选定范围未来的 K 线并注入无未来函数标记', () => {
    const { controller, dataState, selectedRange, replayCutoff } = createFixture()
    const bars = createBars()
    publishBars(dataState, bars)
    selectedRange.set({ from: Date.parse('2026-09-01'), to: Date.parse('2026-09-03') })
    const cutoff = Date.parse('2026-09-02')
    replayCutoff.set(cutoff)

    const text = controller.getContext().selectedKLineBars
    expect(text).toBe(
      `${bars[0]!.timestamp},${bars[1]!.timestamp}\n[Bar Replay Active: Historical cutoff = t:${cutoff}. Future bars beyond this timestamp are strictly masked (Zero Look-Ahead Bias).]`,
    )
  })

  it('选中图元按落点投影，无法寻址的容器保留为 null', () => {
    const { controller, dataState, drawings, selectedDrawingIds } = createFixture()
    publishBars(dataState)
    drawings.set([
      {
        id: 'd-main',
        kind: 'horizontal-line',
        paneId: 'main',
        visible: true,
        anchors: [{ id: 'a1', type: 'horizontal', price: 10 }],
        params: {},
        style: { stroke: '#fff' },
      },
      {
        id: 'd-sub',
        kind: 'horizontal-line',
        paneId: 'pane-a',
        visible: true,
        anchors: [{ id: 'a2', type: 'horizontal', price: 12 }],
        params: {},
        style: { stroke: '#fff' },
      },
      {
        id: 'd-other',
        kind: 'horizontal-line',
        paneId: 'pane-other',
        visible: true,
        anchors: [{ id: 'a3', type: 'horizontal', price: 14 }],
        params: {},
        style: { stroke: '#fff' },
      },
    ])
    selectedDrawingIds.set(['d-main', 'd-sub', 'd-other'])
    const selection = controller.getContext().drawingSelection
    expect(selection?.selectedIds).toEqual(['d-main', 'd-sub'])
    expect(selection?.drawings.map((item) => item.row)).toEqual([0, 1])
    expect(selection?.drawings[0]?.anchors).toEqual([{ price: 10 }])
  })
})

describe('chart agent tool wiring', () => {
  it('控制器暴露组合根注入的工具依赖，不自行构造', () => {
    const tools = stubTools()
    const controller = createChartAgentController({
      activeBuffer: createDataState().readonly.activeBuffer,
      currentSpec: createSignal<SymbolSpec | null>(null),
      selectedRange: createSignal<{ from: number; to: number } | null>(null),
      drawings: createSignal<ReadonlyArray<DrawingObject>>([]),
      selectedDrawingIds: createSignal<ReadonlyArray<string>>([]),
      readPaneRow: () => null,
      formatAnchorTime: (timestamp) => `t:${timestamp}`,
      tools,
      marketDataTextFormatter: {
        formatBars: vi.fn(() => ''),
        formatChartBars: vi.fn(() => ''),
        formatInstrumentLookup: vi.fn(() => ''),
        formatTimeShareDays: vi.fn(() => ''),
      },
    })
    expect(controller.tools).toBe(tools)
  })
})
