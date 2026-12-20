/** 验证绘图帧投影在绘制前一次性产出图元和轴装饰。 */
import { describe, expect, it } from 'vitest'
import {
  createKLineData,
  createMockBoundRenderContext,
  createMockRenderContext,
  type MockRenderContextOverrides,
} from '@/engine/__tests__/helpers/renderTestKit'
import { Pane } from '@/engine/pane/impl/layout/pane.js'
import {
  type BoundRenderContext,
  type DrawingFrameProjection,
  type DrawingPrimitive,
  type LinePrimitive,
  POINT_ROLE,
  type PointPrimitive,
  type RenderContext,
} from '@/foundation/plugin'
import { wrapPaneInfo } from '@/foundation/plugin/impl/wrapPaneInfo.js'
import { createSignal } from '@/foundation/reactivity/signal'
import { darkTheme, lightTheme } from '@/foundation/tokens/index.js'
import type { ChartSeriesDatum, KLineData, TimeShareData } from '@/foundation/types/price.js'
import { createDrawingObject } from '../../__tests__/helpers/drawingTestKit'
import { createDrawingFrame } from '../../__tests__/helpers/drawingTestKit.js'
import type { DrawingSeriesReader } from '../../data/impl/DrawingSeriesReader.js'
import type { DrawingSeriesQuery } from '../../data/types.js'
import { DrawingStore } from '../../render/impl/DrawingStore'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay'
import { DrawingTypeRegistry, registerBuiltinDrawingTypes } from '../../shape/registry'
import type { DrawingKind, DrawingObject } from '../../types'
import { resolveDrawingRenderAxis } from '../impl/drawingAxis.js'
import { createDrawingSeriesSnapshot } from '../impl/drawingFrame'
import { computeDrawingPriceRange, projectDrawingsForFrame } from '../impl/frameProjection'

/** 构造仅覆盖趋势线投影的最小 RenderContext。 */
function createContext(overrides: MockRenderContextOverrides = {}): RenderContext {
  return createMockRenderContext({
    data: [
      { timestamp: 1_000, open: 1, high: 2, low: 0, close: 1 },
      { timestamp: 2_000, open: 2, high: 3, low: 1, close: 2 },
    ],
    range: { start: 0, end: 2 },
    // 理想槽距 18+2=20，中心起点 2+(17-1)/2=10，与封存中心保持一致。
    kWidth: 18,
    kGap: 2,
    paneWidth: 100,
    kLinePositions: [7, 27],
    kLineCenters: [10, 30],
    viewport: { scrollLeft: 0, plotWidth: 100, plotHeight: 100 },
    pane: { id: 'main', height: 100, yAxis: { priceToY: (price) => 100 - price } },
    ...overrides,
  })
}

/** 从测试上下文构造帧级 K 线快照；各入口显式传入同一份数组。 */
function snapshotOf(context: RenderContext) {
  return createDrawingSeriesSnapshot(context.data)
}

/**
 * 可计数 Proxy 序列：只观测 filter 调用次数，不改变数组内容与读取语义。
 * @param items 原始帧序列
 * @returns 代理数组与 filter 调用计数读取器
 */
function createFilterCountingSeries(items: ReadonlyArray<ChartSeriesDatum>): {
  readonly data: ReadonlyArray<ChartSeriesDatum>
  readonly filterCalls: () => number
} {
  let filterCalls = 0
  const data = new Proxy([...items], {
    get(target, property, receiver) {
      if (property !== 'filter') return Reflect.get(target, property, receiver)
      return (
        predicate: (value: ChartSeriesDatum, index: number, array: ChartSeriesDatum[]) => boolean,
      ) => {
        filterCalls += 1
        return target.filter(predicate)
      }
    },
  })
  return { data, filterCalls: () => filterCalls }
}

/** 基准趋势线图元，只声明用例关心的差异。 */
const createTrendDrawing = (overrides: Partial<DrawingObject> = {}) =>
  createDrawingObject({
    id: 'trend',
    kind: 'trend-line',
    anchors: [
      { id: 'a', time: 1_000, price: 10 },
      { id: 'b', time: 2_000, price: 20 },
    ],
    ...overrides,
  })

/** 从帧投影中取出点图元（含线段中点手柄）。 */
function pointPrimitives(
  primitives: ReadonlyArray<DrawingPrimitive>,
): ReadonlyArray<PointPrimitive> {
  return primitives.filter((primitive): primitive is PointPrimitive => primitive.kind === 'point')
}

/** 从帧投影中取出线图元；其端点在选中态充当锚点。 */
function linePrimitives(primitives: ReadonlyArray<DrawingPrimitive>): ReadonlyArray<LinePrimitive> {
  return primitives.filter((primitive): primitive is LinePrimitive => primitive.kind === 'line')
}

/** 平滑顶底夹具：斜线 (10,90)-(30,80)，水平线 (10,95)-(30,95)。 */
function createFlatLineDrawing(id: string): DrawingObject {
  return createDrawingObject({
    id,
    kind: 'flat-line',
    anchors: [
      { id: 'a', time: 1_000, price: 10 },
      { id: 'b', time: 2_000, price: 20 },
      { id: 'h1', time: 1_000, price: 5 },
      { id: 'h2', time: 2_000, price: 5 },
    ],
  })
}

/** 用单个图元跑一次帧投影，selected 决定其是否被选中。 */
function projectSingleDrawing(
  drawing: DrawingObject,
  selected: boolean,
  context: RenderContext = createContext(),
): DrawingFrameProjection {
  const store = new DrawingStore({
    drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
    selectedDrawingIds$: createSignal<ReadonlyArray<string>>(selected ? [drawing.id] : []),
  })
  const definitions = new DrawingTypeRegistry()
  registerBuiltinDrawingTypes(definitions)
  return projectDrawingsForFrame(
    store,
    definitions,
    createDrawingFrame(context, [drawing]),
    snapshotOf(context),
  )
}

/** 10 根 K 线的上下文；可见区间由用例指定，用于验证投影裁剪。 */
function createRangeContext(range: { start: number; end: number }): BoundRenderContext {
  return createMockBoundRenderContext({ data: createKLineData(10), range })
}

describe('绘图图元借用窗格坐标轴', () => {
  it.each(['first-output', 'replacement-output'])('图元 %s 无需轴绑定即可使用指标所在轴', (id) => {
    const pane = new Pane('main')
    pane.setLayout(0, 100)
    pane.setAxes(
      [
        { objectIds: ['price-series'], axisId: 'price-axis', side: 'right' },
        { objectIds: ['indicator'], axisId: 'indicator-axis', side: 'right' },
      ],
      'price-axis',
    )
    pane.axis('price-axis').setRange({ minPrice: 0, maxPrice: 1000 })
    pane.axis('indicator-axis').setRange({ minPrice: 0, maxPrice: 100 })
    const drawing = createTrendDrawing({ id, ownerId: 'indicator' })
    const context = { ...createContext(), pane: wrapPaneInfo(pane) }
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
      getIndicatorDrawings: () => [drawing],
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    expect(pane.objectAxis(drawing.id)).toBeNull()
    expect(resolveDrawingRenderAxis(pane, drawing)).toBe('indicator-axis')
    const projection = projectDrawingsForFrame(store, definitions, context, snapshotOf(context))
    expect(linePrimitives(projection.primitives)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ a: { x: 10, y: 90 }, b: { x: 30, y: 80 } }),
      ]),
    )
    expect(pane.objectAxis(drawing.id)).toBeNull()
  })

  it('手绘图元直接用多轴窗格的主轴，无需图元绑定', () => {
    const pane = new Pane('main')
    pane.setLayout(0, 100)
    pane.setAxes(
      [
        { objectIds: ['volume'], axisId: 'volume-axis', side: 'right' },
        { objectIds: ['indicator'], axisId: 'indicator-axis', side: 'right' },
      ],
      'volume-axis',
    )
    pane.axis('volume-axis').setRange({ minPrice: 0, maxPrice: 100 })
    pane.axis('indicator-axis').setRange({ minPrice: 0, maxPrice: 1000 })
    const drawing = createTrendDrawing({ id: 'hand-drawing' })
    const context = { ...createContext(), pane: wrapPaneInfo(pane) }
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    expect(pane.objectAxis(drawing.id)).toBeNull()
    expect(resolveDrawingRenderAxis(pane, drawing)).toBe('volume-axis')
    const projection = projectDrawingsForFrame(store, definitions, context, snapshotOf(context))
    expect(linePrimitives(projection.primitives)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ a: { x: 10, y: 90 }, b: { x: 30, y: 80 } }),
      ]),
    )
  })

  it('owner 缺失时不会使用图元身份或其它对象的轴', () => {
    const pane = new Pane('main')
    pane.setAxes(
      [{ objectIds: ['drawing'], axisId: 'unrelated-axis', side: 'right' }],
      'unrelated-axis',
    )
    expect(() =>
      resolveDrawingRenderAxis(pane, { id: 'drawing', ownerId: 'missing-indicator' }),
    ).toThrow('所属对象 missing-indicator 未绑定轴')
  })
})

describe('会话预览的标的可见性', () => {
  it.each([undefined, 'active-symbol'])(
    '当前标的 %s 下预览携带同一标的并保留连线和端点',
    (symbolKey) => {
      const preview = createTrendDrawing({
        id: PREVIEW_ID,
        ...(symbolKey === undefined ? {} : { symbolKey }),
      })
      const store = new DrawingStore({
        drawings$: createSignal<ReadonlyArray<DrawingObject>>([]),
        selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
        getOverlay: () => [preview],
      })
      const definitions = new DrawingTypeRegistry()
      registerBuiltinDrawingTypes(definitions)
      const context = createContext({ symbolKey })
      const projection = projectDrawingsForFrame(
        store,
        definitions,
        createDrawingFrame(context, [preview]),
        snapshotOf(context),
        null,
        'session',
      )

      expect(linePrimitives(projection.primitives)).toHaveLength(1)
      // 预览不再依赖 line 端点：锚点手柄由中央布局统一产出。
      expect(
        projection.primitives.filter(
          (primitive) => primitive.kind === 'point' && primitive.role === POINT_ROLE.anchor,
        ),
      ).toHaveLength(2)
    },
  )

  it('正式图元和已绑定其他标的的预览仍按标的过滤', () => {
    for (const drawing of [
      createTrendDrawing(),
      createTrendDrawing({ symbolKey: 'other-symbol' }),
      createTrendDrawing({ id: PREVIEW_ID, symbolKey: 'other-symbol' }),
    ]) {
      expect(
        projectSingleDrawing(drawing, false, createContext({ symbolKey: 'active-symbol' }))
          .primitives,
      ).toEqual([])
    }
  })
})

describe('computeDrawingPriceRange', () => {
  it('滚动后只汇总当前可见图元，隐藏和非法坐标不污染极值', () => {
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const drawings = [0, 6].map((index) =>
      createTrendDrawing({
        id: `range-${index}`,
        anchors: [
          { id: 'a', logicalIndex: index, price: index + 10 },
          { id: 'b', logicalIndex: index + 1, price: index + 20 },
        ],
      }),
    )
    const ignored = [
      createTrendDrawing({ visible: false }),
      createTrendDrawing({ anchors: [{ id: 'a', logicalIndex: 0, price: Number.NaN }] }),
      createTrendDrawing({ anchors: [{ id: 'a', logicalIndex: Number.NaN, price: 1000 }] }),
      createTrendDrawing({ anchors: [{ id: 'a', time: -1000, price: 1000 }] }),
    ]
    const context = createRangeContext({ start: 0, end: 3 })

    const seriesData = snapshotOf(context)
    expect(
      computeDrawingPriceRange([...drawings, ...ignored], definitions, context, seriesData),
    ).toEqual({
      min: 10,
      max: 20,
    })
    const shiftedContext = createRangeContext({ start: 6, end: 9 })
    expect(
      computeDrawingPriceRange(
        [...drawings, ...ignored],
        definitions,
        shiftedContext,
        snapshotOf(shiftedContext),
      ),
    ).toEqual({ min: 16, max: 26 })
    const emptyContext = createRangeContext({ start: 3, end: 3 })
    expect(
      computeDrawingPriceRange(drawings, definitions, emptyContext, snapshotOf(emptyContext)),
    ).toBeNull()
  })
})

describe('createDrawingSeriesSnapshot', () => {
  const bars: readonly KLineData[] = [
    { timestamp: 1_000, open: 1, high: 2, low: 0, close: 1 },
    { timestamp: 2_000, open: 2, high: 3, low: 1, close: 2 },
  ]
  const timeSharePoint: TimeShareData = {
    timestamp: 1_500,
    price: 1.5,
    average: 1.4,
    volume: 10,
  }
  const nonNumericClose: TimeShareData & { close: string } = {
    ...timeSharePoint,
    timestamp: 1_800,
    close: '1.8',
  }
  const cases: ReadonlyArray<{
    readonly name: string
    readonly input: ReadonlyArray<ChartSeriesDatum>
    readonly expected: readonly KLineData[]
  }> = [
    { name: '纯 K 线保留全部条目', input: bars, expected: bars },
    {
      name: '混合分时数据只保留 close 为数字的 K 线',
      input: [bars[0]!, timeSharePoint, nonNumericClose, bars[1]!],
      expected: bars,
    },
    { name: '纯分时数据得到空快照', input: [timeSharePoint, nonNumericClose], expected: [] },
  ]

  it.each(cases)('$name', ({ input, expected }) => {
    expect(createDrawingSeriesSnapshot(input)).toEqual(expected)
  })
})

describe('帧级 K 线快照共享', () => {
  it('同一快照供价格范围与多层多图元投影共用，原始序列全程只过滤一次', () => {
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const counted = createFilterCountingSeries([
      { timestamp: 1_000, open: 1, high: 4, low: 0.5, close: 2, volume: 10 },
      { timestamp: 2_000, open: 2, high: 6, low: 1.5, close: 4, volume: 30 },
    ])
    const context = createContext({ data: counted.data })
    const priceContext = createMockBoundRenderContext({ data: counted.data })
    const seriesData = snapshotOf(context)
    expect(counted.filterCalls()).toBe(1)

    const verticalAnchors: DrawingObject['anchors'] = [
      { id: 'start', type: 'vertical', time: 1_000 },
      { id: 'end', type: 'vertical', time: 2_000 },
    ]
    /** 数据驱动图元：几何与价格范围都读取共享快照中的成交量 K 线。 */
    const profile = (id: string, extra: Partial<DrawingObject> = {}) =>
      createDrawingObject({
        id,
        kind: 'fixed-range-vp',
        anchors: verticalAnchors,
        params: { rows: 4, valueAreaPct: 100, widthPct: 35, side: 'left' },
        ...extra,
      })
    const userDrawings = [
      profile('profile-a'),
      profile('profile-b'),
      createTrendDrawing({ id: 'trend' }),
    ]
    const indicatorDrawing = profile('profile-indicator', { ownerId: 'indicator-a' })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>(userDrawings),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
      getIndicatorDrawings: () => [indicatorDrawing],
      getOverlay: () => [profile(PREVIEW_ID)],
    })

    // 0.5 来自成交量分布几何；若投影重新过滤或拿不到共享快照，只剩趋势线锚点的 10..20。
    expect(
      computeDrawingPriceRange(
        [...userDrawings, indicatorDrawing],
        definitions,
        priceContext,
        seriesData,
      ),
    ).toEqual({ min: 0.5, max: 20 })

    const projections = [
      projectDrawingsForFrame(store, definitions, context, seriesData, null, 'committed', null, 'user'),
      projectDrawingsForFrame(
        store,
        definitions,
        context,
        seriesData,
        null,
        'committed',
        null,
        'indicator',
      ),
      projectDrawingsForFrame(store, definitions, context, seriesData, null, 'session', null, 'all'),
    ]
    for (const projection of projections) {
      expect(projection.primitives.some((primitive) => primitive.kind === 'area')).toBe(true)
    }
    expect(counted.filterCalls()).toBe(1)
  })
})

describe('projectDrawingsForFrame', () => {
  it.each(['none', 'right', 'left', 'both'] as const)(
    'uses the same time anchors and %s extension for drawing and price range',
    (extend) => {
      const context = createRangeContext({ start: 5, end: 8 })
      const definitions = new DrawingTypeRegistry()
      registerBuiltinDrawingTypes(definitions)
      const first = context.data[0]!.timestamp
      const second = context.data[1]!.timestamp
      const drawing = createTrendDrawing({
        xloc: 'bar_time',
        extend,
        anchors: [
          { id: 'a', time: first, price: 100 },
          { id: 'b', time: first + (second - first) / 2, price: 200 },
        ],
      })
      const range = computeDrawingPriceRange([drawing], definitions, context, snapshotOf(context))
      const projection = projectSingleDrawing(drawing, false, context)
      const visible = extend === 'right' || extend === 'both'
      expect(range).toEqual(visible ? { min: 100, max: 200 } : null)
      expect(projection.primitives.length > 0).toBe(visible)
    },
  )

  it('projects profile reference lines beyond the last candle through the shared cadence', () => {
    const start = Date.UTC(2026, 0, 5)
    const context = createContext({
      data: [
        { timestamp: start, open: 1, high: 2, low: 0, close: 1 },
        { timestamp: start + 300_000, open: 1, high: 2, low: 0, close: 1 },
      ],
      period: '5',
      marketSession: { timeZone: 'UTC', sessions: [{ open: 0, close: 1440 }] },
    })
    const bar = createDrawingObject({
      id: 'profile',
      kind: 'rectangle',
      xloc: 'bar_time',
      anchors: [
        { id: 'a', time: start, price: 10 },
        { id: 'b', time: start + 108_000, price: 10 },
        { id: 'c', time: start + 108_000, price: 20 },
        { id: 'd', time: start, price: 20 },
      ],
    })
    expect(projectSingleDrawing(bar, false, context).primitives.length).toBeGreaterThan(0)
    const line = createTrendDrawing({
      xloc: 'bar_time',
      anchors: [
        { id: 'a', time: start, price: 15 },
        { id: 'b', time: start + 360_000, price: 15 },
      ],
    })
    expect(linePrimitives(projectSingleDrawing(line, false, context).primitives)).toHaveLength(1)
    // 末根之后的端点按常规槽距外推，不再依赖交易日历补齐未来开盘。
    const beyondLast = createTrendDrawing({
      xloc: 'bar_time',
      anchors: [
        { id: 'a', time: start, price: 15 },
        { id: 'b', time: start + 660_000, price: 15 },
      ],
    })
    expect(
      linePrimitives(projectSingleDrawing(beyondLast, false, context).primitives),
    ).toHaveLength(1)
  })

  it('projects timestamp positions between bars through the shared continuous X axis', () => {
    const drawing = createTrendDrawing({
      ownerId: 'indicator',
      xloc: 'bar_time',
      anchors: [
        { id: 'a', time: 1500, price: 10 },
        { id: 'b', time: 2000, price: 20 },
      ],
    })
    expect(linePrimitives(projectSingleDrawing(drawing, false).primitives)).toMatchObject([
      { a: { x: 20, y: 90 }, b: { x: 30, y: 80 } },
    ])
  })
  it('resolves script color aliases in drawing text through the active theme', () => {
    const drawing = createDrawingObject({
      id: 'label',
      kind: 'label',
      anchors: [{ id: 'a', logicalIndex: 0, price: 10 }],
      style: { stroke: '#2962ff', textColor: '@red', fontSize: 11 },
      text: { value: 'HH', align: 'center', verticalAlign: 'middle' },
    })
    const primitive = projectSingleDrawing(drawing, false).primitives.find(
      (item) => item.kind === 'text',
    )
    // 文字颜色和字号只来自样式，别名在这里统一解析成主题色值。
    expect(primitive?.style.textColor).toBe(lightTheme.colors.scriptPalette.red)
    expect(primitive?.style.fontSize).toBe(11)
  })
  it('resolves theme token colors in drawing params through the active theme', () => {
    const drawing = createDrawingObject({
      id: 'frvp',
      kind: 'fixed-range-vp',
      anchors: [
        { id: 'a', type: 'vertical', time: 1_000 },
        { id: 'b', type: 'vertical', time: 2_000 },
      ],
      params: {
        rows: 2,
        valueAreaPct: 100,
        widthPct: 100,
        vahColor: '@token:text.secondary',
        valColor: '@token:text.secondary',
        pocColor: '@token:foreground',
      },
    })
    const data = [
      { timestamp: 1_000, open: 10, high: 12, low: 8, close: 11, volume: 100 },
      { timestamp: 2_000, open: 11, high: 12, low: 9, close: 9, volume: 50 },
    ]
    const strokes = (theme: 'light' | 'dark') =>
      linePrimitives(
        projectSingleDrawing(
          drawing,
          false,
          createContext({ theme, data, range: { start: 0, end: 2 } }),
        ).primitives,
      ).map((primitive) => primitive.style.stroke)
    // 参数颜色和样式颜色走同一个主题解析边界，切换主题后三条线跟着变。
    expect(strokes('light')).toEqual(
      expect.arrayContaining([lightTheme.colors.foreground, lightTheme.colors.text.secondary]),
    )
    expect(strokes('dark')).toEqual(
      expect.arrayContaining([darkTheme.colors.foreground, darkTheme.colors.text.secondary]),
    )
  })
  it('projects indicator index anchors with no handles even if selected', () => {
    const drawing = createTrendDrawing({
      ownerId: 'indicator',
      extend: 'left',
      anchors: [
        { id: 'a', logicalIndex: 0, price: 10 },
        { id: 'b', logicalIndex: 3, price: 20 },
      ],
    })
    const projection = projectSingleDrawing(drawing, true)
    expect(linePrimitives(projection.primitives)).toMatchObject([
      { a: { x: 10, y: 90 }, extend: 'left', showEndpoints: false },
    ])
    expect(pointPrimitives(projection.primitives)).toHaveLength(0)
    expect(projection.yAxisRanges).toHaveLength(0)
  })

  it('retains na objects without projecting invalid coordinates', () => {
    const drawing = createTrendDrawing({
      ownerId: 'indicator',
      anchors: [
        { id: 'a', logicalIndex: Number.NaN, price: 10 },
        { id: 'b', logicalIndex: 1, price: 20 },
      ],
    })
    expect(projectSingleDrawing(drawing, false).primitives).toHaveLength(0)
  })
  it('registers selected drawing axis labels into the frame collectors without mutating ranges', () => {
    const drawing = createTrendDrawing({ style: { stroke: '#2962ff', strokeWidth: 1 } })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>(['trend']),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const context = createContext()

    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )

    expect(projection.primitives).not.toEqual([])
    const priceLabels = projection.axisLabels.filter((label) => label.kind === 'value')
    const timeLabels = projection.axisLabels.filter((label) => label.kind === 'time')
    expect(priceLabels.map((label) => label.value)).toEqual([10, 20])
    expect(timeLabels.map((label) => label.index)).toEqual([0, 1])
    expect(projection.yAxisRanges).toHaveLength(1)
    expect(context.yAxisRanges).toHaveLength(0)
  })

  it('keeps the line body stroke width unchanged when selected', () => {
    const drawing = createTrendDrawing({ style: { stroke: '#2962ff', strokeWidth: 2 } })

    const projection = projectSingleDrawing(drawing, true)

    // 选中态只对齐描边，线身不加粗：线图元仍沿用图元自身的 strokeWidth。
    expect(
      linePrimitives(projection.primitives).map((primitive) => primitive.style?.strokeWidth),
    ).toEqual([2])
  })

  it('keeps the anchors of an in-progress preview visible', () => {
    // 预览只经会话 overlay 参与绘制，committed 列表里的同名 id 会被丢弃。
    const preview = createDrawingObject({
      id: PREVIEW_ID,
      kind: 'horizontal-ray',
      anchors: [{ id: 'a', type: 'point', time: 1_000, price: 25 }],
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
      getOverlay: () => [preview],
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    const context = createContext()
    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [preview]),
      snapshotOf(context),
    )

    // 预览未选中，但正在放置的锚点仍要投影。
    expect(pointPrimitives(projection.primitives).map((primitive) => primitive.role)).toEqual([
      'anchor',
    ])
  })

  it.each([
    { anchors: 1, lines: 0 },
    { anchors: 2, lines: 1 },
  ])(
    'draws $lines preview line(s) for $anchors pending anchor(s)',
    ({ anchors: anchorCount, lines }) => {
      const preview = createDrawingObject({
        id: PREVIEW_ID,
        kind: 'fib-extension-trend',
        anchors: Array.from({ length: anchorCount }, (_, index) => ({
          id: `a${index}`,
          type: 'point' as const,
          time: 1_000 + index * 1_000,
          price: 20 + index * 10,
        })),
      })
      const store = new DrawingStore({
        drawings$: createSignal<ReadonlyArray<DrawingObject>>([]),
        selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
        getOverlay: () => [preview],
      })
      const definitions = new DrawingTypeRegistry()
      registerBuiltinDrawingTypes(definitions)

      const context = createContext()
      const projection = projectDrawingsForFrame(
        store,
        definitions,
        createDrawingFrame(context, [preview]),
        snapshotOf(context),
      )

      // 未完整图元由几何入口统一画已落锚点折线；一个锚点还构不成线，只显示手柄。
      expect(linePrimitives(projection.primitives)).toHaveLength(lines)
      expect(pointPrimitives(projection.primitives).map((primitive) => primitive.role)).toEqual(
        Array.from({ length: anchorCount }, () => 'anchor'),
      )
    },
  )

  it('hides every anchor of an unselected drawing', () => {
    const flatLine = projectSingleDrawing(createFlatLineDrawing('flat'), false)
    expect(linePrimitives(flatLine.primitives).map((primitive) => primitive.showEndpoints)).toEqual(
      [false, false],
    )
    expect(pointPrimitives(flatLine.primitives)).toEqual([])

    // 显式锚点点图元同样不投影：未选中态只剩线与填充。
    const ray = projectSingleDrawing(
      createDrawingObject({
        id: 'ray',
        kind: 'horizontal-ray',
        anchors: [{ id: 'a', type: 'point', time: 1_000, price: 25 }],
      }),
      false,
    )
    expect(pointPrimitives(ray.primitives)).toEqual([])
  })

  const handleCases: ReadonlyArray<{
    label: string
    drawing: DrawingObject
    selected: boolean
    midpoints: ReadonlyArray<{ x: number; y: number }>
  }> = [
    {
      label: 'a selected drawing',
      drawing: createFlatLineDrawing('flat'),
      selected: true,
      // 锚点屏幕位置为 (10,90)、(30,80)、(10,95)、(30,95)：手柄落在两条线的中点。
      midpoints: [
        { x: 20, y: 85 },
        { x: 20, y: 95 },
      ],
    },
    {
      label: 'an unselected drawing',
      drawing: createFlatLineDrawing('flat'),
      selected: false,
      midpoints: [],
    },
    {
      label: 'a drawing without a line table',
      drawing: createDrawingObject({
        id: 'trend',
        kind: 'trend-line',
        anchors: [
          { id: 'a', time: 1_000, price: 10 },
          { id: 'b', time: 2_000, price: 20 },
        ],
      }),
      selected: true,
      midpoints: [],
    },
  ]

  it.each(handleCases)(
    'projects a vertical handle per line midpoint for $label',
    ({ drawing, selected, midpoints }) => {
      const projection = projectSingleDrawing(drawing, selected)

      const handles = pointPrimitives(projection.primitives).filter(
        (primitive) => primitive.role === POINT_ROLE['translate-handle'],
      )
      expect(handles.map((primitive) => primitive.point)).toEqual(midpoints)
      // 手柄统一压在所有图元之后，不被后画的图元遮住。
      expect(handles.length === 0 ? [] : projection.primitives.slice(-handles.length)).toEqual(
        handles,
      )
    },
  )

  it('attaches a persisted line label to its matching line primitive', () => {
    const drawing = createTrendDrawing({
      id: 'labeled-trend',
      labels: { line: { text: '趋势', position: 'start' } },
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    const context = createContext()
    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )

    expect(projection.primitives).toEqual([
      expect.objectContaining({
        kind: 'line',
        // 线段标签基线固定为 bottom：锚点即文本块底边，宿主输入框据此对齐。
        text: expect.objectContaining({ text: '趋势', position: 'start', baseline: 'bottom' }),
      }),
    ])
  })

  it('attaches an arrow label to its line primitive', () => {
    const drawing = createDrawingObject({
      id: 'labeled-arrow',
      kind: 'arrow',
      anchors: [
        { id: 'a', time: 1_000, price: 10 },
        { id: 'b', time: 2_000, price: 20 },
      ],
      labels: { line: { text: '箭头', position: 'end' } },
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    const context = createContext()
    expect(
      projectDrawingsForFrame(
        store,
        definitions,
        createDrawingFrame(context, [drawing]),
        snapshotOf(context),
      ).primitives,
    ).toEqual([
      expect.objectContaining({
        kind: 'line',
        text: expect.objectContaining({ text: '箭头', position: 'end' }),
      }),
    ])
  })

  it('keeps bottom and inside labels on their targets when a rectangle omits its right edge', () => {
    const drawing = createDrawingObject({
      id: 'rectangle',
      kind: 'rectangle',
      extend: 'right',
      anchors: [
        { id: 'tl', time: 1_000, price: 20 },
        { id: 'tr', time: 2_000, price: 20 },
        { id: 'br', time: 2_000, price: 10 },
        { id: 'bl', time: 1_000, price: 10 },
      ],
      labels: {
        right: { text: 'Right', position: 'center' },
        bottom: { text: 'Support', position: 'center' },
        inside: { text: 'Range', position: 'center' },
      },
    })
    const { primitives } = projectSingleDrawing(drawing, false)
    expect(primitives).not.toContainEqual(expect.objectContaining({ labelTarget: 'right' }))
    expect(primitives).toContainEqual(
      expect.objectContaining({
        kind: 'line',
        labelTarget: 'bottom',
        text: expect.objectContaining({ text: 'Support' }),
      }),
    )
    expect(primitives).toContainEqual(
      expect.objectContaining({
        kind: 'area',
        labelTarget: 'inside',
        text: expect.objectContaining({ text: 'Range' }),
      }),
    )
  })

  it('re-resolves timestamp anchors after older data prepends and ignores the stale index', () => {
    // 创建时的 index 为 0/1；前方插入两根旧 K 线后它们应变为 2/3。
    const drawing = createTrendDrawing()
    const context = createContext({
      data: [
        { timestamp: -1_000, open: 0, high: 1, low: -1, close: 0 },
        { timestamp: 0, open: 0, high: 1, low: -1, close: 0 },
        { timestamp: 1_000, open: 1, high: 2, low: 0, close: 1 },
        { timestamp: 2_000, open: 2, high: 3, low: 1, close: 2 },
      ],
      range: { start: 2, end: 4 },
      kLineCenters: [10, 30],
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>(['trend']),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )

    expect(
      projection.axisLabels.filter((label) => label.kind === 'value').map((label) => label.value),
    ).toEqual([10, 20])
    expect(projection.axisLabels.filter((label) => label.kind === 'time')).toHaveLength(2)
  })

  it('keeps the line geometry when an endpoint is after the visible range without registering it', () => {
    const drawing = createTrendDrawing({
      anchors: [
        { id: 'a', time: 1_000, price: 10 },
        { id: 'b', time: 3_000, price: 20 },
      ],
    })
    const context = createContext({
      data: [
        { timestamp: 1_000, open: 1, high: 2, low: 0, close: 1 },
        { timestamp: 2_000, open: 2, high: 3, low: 1, close: 2 },
        { timestamp: 3_000, open: 3, high: 4, low: 2, close: 3 },
      ],
      paneWidth: 40,
      viewport: { scrollLeft: 0, plotWidth: 40, plotHeight: 100 },
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>(['trend']),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)

    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )
    expect(projection.primitives.find((primitive) => primitive.kind === 'line')).toMatchObject({
      a: { x: 10 },
      b: { x: 50 },
    })
    expect(
      projection.axisLabels.filter((label) => label.kind === 'time').map((label) => label.index),
    ).toEqual([0])
    expect(
      projection.axisLabels.filter((label) => label.kind === 'value').map((label) => label.value),
    ).toEqual([10])
  })

  it('未来锚点按常规槽距投影，不依赖交易日历', () => {
    const drawing = createTrendDrawing({
      anchors: [
        { id: 'a', time: 1_000, price: 10 },
        { id: 'b', time: 4_000, price: 20 },
      ],
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>(['trend']),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const context = createContext({
      range: { start: 0, end: 5 },
      kLineCenters: [10, 30, 50, 70, 90],
    })
    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )
    expect(linePrimitives(projection.primitives)).toHaveLength(1)
    // 用户锚点吸附槽位：两根 K 线的常规槽距为 1000ms，4000ms 落在第 3 槽位。
    expect(linePrimitives(projection.primitives)[0]).toMatchObject({ a: { x: 10 }, b: { x: 70 } })
    expect(
      projection.axisLabels.filter((label) => label.kind === 'time').map((label) => label.text)[1],
    ).toBe(context.displayTimeFormatter.formatDate(4000))
    expect(drawing.anchors[1]?.time).toBe(4000)
  })

  it('intraday anchor time tags include the clock time', () => {
    const start = Date.UTC(2026, 0, 5, 1, 35)
    const drawing = createTrendDrawing({
      anchors: [
        { id: 'a', time: start, price: 10 },
        { id: 'b', time: start + 5 * 60_000, price: 20 },
      ],
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>(['trend']),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const context = createContext({
      data: Array.from({ length: 4 }, (_, index) => ({
        timestamp: start + index * 5 * 60_000,
        open: 1,
        high: 2,
        low: 0,
        close: 1,
      })),
      range: { start: 0, end: 4 },
      period: '5',
      kLineCenters: [10, 30, 50, 70],
    })

    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )

    expect(
      projection.axisLabels.filter((label) => label.kind === 'time').map((label) => label.text)[0],
    ).toBe(context.displayTimeFormatter.formatDateTime(start))
  })

  /** 用单个已选中图元跑一次帧投影，断言其轴标签语义。 */
  function projectSingleAnchor(kind: DrawingKind, anchors: DrawingObject['anchors']) {
    const drawing = createDrawingObject({ id: 'subject', kind, anchors })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([drawing.id]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const context = createContext()
    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )
    return { projection, context }
  }

  const singleAnchorLabelCases: ReadonlyArray<{
    label: string
    kind: DrawingKind
    anchors: DrawingObject['anchors']
    yAxisPrices: ReadonlyArray<number>
    xAxisLabelCount: number
  }> = [
    {
      label: 'horizontal line',
      kind: 'horizontal-line',
      // 无时间锚点：index 为 -1，价格轴标签仍须投影。
      anchors: [{ id: 'a', type: 'horizontal', price: 30 }],
      yAxisPrices: [30],
      xAxisLabelCount: 0,
    },
    {
      label: 'horizontal ray',
      kind: 'horizontal-ray',
      anchors: [{ id: 'a', type: 'point', time: 1_000, price: 25 }],
      yAxisPrices: [25],
      xAxisLabelCount: 0,
    },
    {
      label: 'vertical line',
      kind: 'vertical-line',
      anchors: [{ id: 'a', type: 'vertical', time: 1_000 }],
      yAxisPrices: [],
      xAxisLabelCount: 1,
    },
  ]

  it.each(singleAnchorLabelCases)(
    'projects only the required axis label for a $label',
    ({ kind, anchors, yAxisPrices, xAxisLabelCount }) => {
      const { projection } = projectSingleAnchor(kind, anchors)
      const priceLabels = projection.axisLabels.filter((label) => label.kind === 'value')
      const timeLabels = projection.axisLabels.filter((label) => label.kind === 'time')
      expect(priceLabels.map((label) => label.value)).toEqual(yAxisPrices)
      expect(timeLabels).toHaveLength(xAxisLabelCount)
    },
  )

  it.each([
    {
      label: 'horizontal line',
      kind: 'horizontal-line' as const,
      anchors: [{ id: 'a', type: 'horizontal' as const, price: 30 }],
      expected: { x: 60, y: 70 },
    },
    {
      label: 'vertical line',
      kind: 'vertical-line' as const,
      anchors: [{ id: 'a', type: 'vertical' as const, time: 1_000 }],
      expected: { x: 10, y: 60 },
    },
  ])('projects the edge translate handle of a selected $label', ({ kind, anchors, expected }) => {
    // 绘图区 100×100、右侧 / 下方内边距 40：手柄落在靠边位置而不是锚点自身。
    const points = projectSingleAnchor(kind, anchors).projection.primitives.filter(
      (primitive) =>
        primitive.kind === 'point' && primitive.role === POINT_ROLE['translate-handle'],
    )
    expect(points).toEqual([expect.objectContaining({ point: expected })])
  })
})

describe('projectDrawingsForFrame snap sources', () => {
  /** 建一个只包含给定图元的 store。 */
  function createStore(drawings: ReadonlyArray<DrawingObject>): DrawingStore {
    return new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>(drawings),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
  }

  function createRegistry(): DrawingTypeRegistry {
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    return definitions
  }

  /** 磁吸候选只认已提交层：会话覆盖是正在被拖拽、位置还会继续变的图元。 */
  it('只有 committed 层输出可吸附线段', () => {
    const store = createStore([
      createDrawingObject({
        id: 't1',
        kind: 'trend-line',
        anchors: [
          { id: 'a', time: 1_000, price: 10 },
          { id: 'b', time: 2_000, price: 20 },
        ],
      }),
    ])
    const definitions = createRegistry()

    const committedContext = createContext()
    const committed = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(committedContext, [{ id: 't1' }]),
      snapshotOf(committedContext),
      null,
      'committed',
    )
    expect(committed.snapLines).toHaveLength(1)
    expect(committed.snapLines[0]!.drawingId).toBe('t1')

    const sessionContext = createContext()
    const session = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(sessionContext, [{ id: 't1' }]),
      snapshotOf(sessionContext),
      null,
      'session',
    )
    expect(session.snapLines).toHaveLength(0)
  })

  /** 水平线段带领域价格，磁吸写回时不必经过屏幕反算。 */
  it('水平线段的 snapLine 携带精确价格', () => {
    const store = createStore([createFlatLineDrawing('f1')])
    const context = createContext()
    const committed = projectDrawingsForFrame(
      store,
      createRegistry(),
      createDrawingFrame(context, [{ id: 'f1' }]),
      snapshotOf(context),
      null,
      'committed',
    )
    expect(committed.snapLines.some((line) => line.price === 5)).toBe(true)
  })

  /** 命中反馈走会话层，位置就是磁吸结果本身，不再做一次换算。 */
  it('磁吸命中点投影为会话层圆点', () => {
    const context = createContext()
    const projection = projectDrawingsForFrame(
      createStore([]),
      createRegistry(),
      context,
      snapshotOf(context),
      null,
      'session',
      { paneId: context.pane.id, x: 12, y: 34 },
    )
    expect(
      pointPrimitives(projection.primitives).map((primitive) => primitive.point),
    ).toContainEqual({ x: 12, y: 34 })
  })
})

describe('projectDrawingsForFrame range culling', () => {
  /** 可见索引区间 5..8；左右两侧各多留一根 K 线。 */
  const visibleRange = { start: 5, end: 8 }

  /** 逻辑索引锚定的单锚点标签。 */
  function labelAt(index: number): DrawingObject {
    return createDrawingObject({
      id: `label-${index}`,
      kind: 'label',
      anchors: [{ id: 'a', type: 'point', logicalIndex: index, price: 10 }],
      style: { stroke: '#ef5350', fontSize: 11 },
      text: { value: 'HH', align: 'center', verticalAlign: 'middle' },
    })
  }

  /** 两个逻辑索引锚定的两锚点图元。 */
  function drawingBetween(
    kind: DrawingKind,
    start: number,
    end: number,
    extend?: 'left' | 'right' | 'both',
  ): DrawingObject {
    return createDrawingObject({
      id: `${kind}-${start}-${end}`,
      kind,
      extend,
      anchors: [
        { id: 'a', type: 'point', logicalIndex: start, price: 10 },
        { id: 'b', type: 'point', logicalIndex: end, price: 20 },
      ],
    })
  }

  /** 四角矩形：上边价格 20、下边价格 10，左右分别落在起止索引。 */
  function rectangleBetween(
    start: number,
    end: number,
    extend?: 'left' | 'right' | 'both',
  ): DrawingObject {
    return createDrawingObject({
      id: `rectangle-${start}-${end}`,
      kind: 'rectangle',
      extend,
      anchors: [
        { id: 'tl', type: 'point', logicalIndex: start, price: 20 },
        { id: 'tr', type: 'point', logicalIndex: end, price: 20 },
        { id: 'br', type: 'point', logicalIndex: end, price: 10 },
        { id: 'bl', type: 'point', logicalIndex: start, price: 10 },
      ],
    })
  }

  /** 单锚点图元；索引决定它落在可见区间的哪一侧。 */
  function anchorAt(kind: DrawingKind, index: number): DrawingObject {
    return createDrawingObject({
      id: `${kind}-${index}`,
      kind,
      anchors: [{ id: 'a', type: 'point', logicalIndex: index, price: 10 }],
    })
  }

  /** 单个图元在当前可见区间下的图元列表。 */
  function project(drawing: DrawingObject): ReadonlyArray<DrawingPrimitive> {
    return projectSingleDrawing(drawing, false, createRangeContext(visibleRange)).primitives
  }

  it.each([
    { index: 6, visible: true },
    { index: 4, visible: true },
    { index: 3, visible: false },
    { index: 8, visible: true },
    { index: 9, visible: false },
  ])('label at index $index is visible: $visible', ({ index, visible }) => {
    expect(project(labelAt(index))).toHaveLength(visible ? 1 : 0)
  })

  it('keeps a bounded drawing that crosses the range and drops one wholly outside', () => {
    const crossing = drawingBetween('trend-line', 1, 20)
    const outside = drawingBetween('trend-line', 1, 2)

    expect(linePrimitives(project(crossing))).toHaveLength(1)
    expect(project(outside)).toHaveLength(0)
  })

  const extentCases: ReadonlyArray<{ label: string; drawing: DrawingObject; visible: boolean }> = [
    {
      label: 'an infinite horizontal line',
      drawing: anchorAt('horizontal-line', 20),
      visible: true,
    },
    {
      label: 'a vertical line outside the range',
      drawing: anchorAt('vertical-line', 20),
      visible: false,
    },
    {
      label: 'a ray extending into the range',
      drawing: anchorAt('horizontal-ray', 1),
      visible: true,
    },
    {
      label: 'a ray extending away from the range',
      drawing: anchorAt('horizontal-ray', 20),
      visible: false,
    },
    {
      label: 'a rectangle extending into the range',
      drawing: rectangleBetween(1, 2, 'right'),
      visible: true,
    },
  ]

  it.each(extentCases)('$label is projected: $visible', ({ drawing, visible }) => {
    expect(project(drawing).length > 0).toBe(visible)
  })

  it('resolves script color aliases on drawing styles', () => {
    const drawing = createTrendDrawing({ style: { stroke: '@red', strokeWidth: 1 } })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const context = createContext()
    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [drawing]),
      snapshotOf(context),
    )
    // 投影后渲染端只见到主题色值，别名不会漏进 primitive。
    expect(linePrimitives(projection.primitives)[0]!.style.stroke).toBe(
      lightTheme.colors.scriptPalette.red,
    )
  })
})

describe('形状锚点手柄', () => {
  const circle = createDrawingObject({
    id: 'circle',
    kind: 'circle',
    anchors: [
      { id: 'center', type: 'point', time: 1_000, price: 100 },
      { id: 'edge', type: 'point', time: 1_000, price: 140 },
    ],
  })

  it('选中时按锚点数量投影手柄，未选中不投影', () => {
    const selected = projectSingleDrawing(circle, true)
    expect(
      selected.primitives.filter(
        (primitive) => primitive.kind === 'point' && primitive.role === POINT_ROLE.anchor,
      ),
    ).toHaveLength(2)
    const idle = projectSingleDrawing(circle, false)
    expect(
      idle.primitives.some(
        (primitive) => primitive.kind === 'point' && primitive.role === POINT_ROLE.anchor,
      ),
    ).toBe(false)
  })
})

describe('数据型图元只在正式层读取窗口', () => {
  /** 记录读取窗口的假读取器；`read` 固定返回加载中。 */
  function createSeriesSpy(): {
    readonly series: DrawingSeriesReader
    readonly reads: Array<{ readonly query: DrawingSeriesQuery }>
  } {
    const reads: Array<{ readonly query: DrawingSeriesQuery }> = []
    return {
      reads,
      series: {
        dispose() {},
        read(query) {
          reads.push({ query })
          return { state: 'loading', timeframe: '15' }
        },
      },
    }
  }

  it('正式层读取一次，会话层不发起读取', () => {
    const drawing = createDrawingObject({
      id: 'magnifier',
      kind: 'magnifier',
      anchors: [
        { id: 'a', type: 'point', time: 1_000, price: 10 },
        { id: 'b', type: 'point', time: 2_000, price: 20 },
      ],
      params: { timeframe: 'auto', upColor: '#26a69a', downColor: '#ef5350' },
      style: { stroke: '#fff', fill: '#000' },
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([drawing]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const context = createDrawingFrame(createContext(), [drawing])
    const spy = createSeriesSpy()

    const committed = projectDrawingsForFrame(
      store,
      definitions,
      context,
      snapshotOf(context),
      null,
      'committed',
      null,
      'user',
      undefined,
      spy.series,
      'candlestick',
    )
    // 日线图表：窗口从第一根时间到第二根结束，多取一根的宽度。
    expect(spy.reads).toEqual([
      {
        query: { timeframe: 'auto', from: 1_000, to: 2_000 + 86_400_000 },
      },
    ])
    expect(committed.primitives.some((primitive) => primitive.kind === 'area')).toBe(true)

    projectDrawingsForFrame(
      store,
      definitions,
      context,
      snapshotOf(context),
      null,
      'session',
      null,
      'all',
      undefined,
      spy.series,
      'candlestick',
    )
    expect(spy.reads).toHaveLength(1)
  })
})

describe('画线价格文本精度沿 RenderContext.priceDecimals 投影', () => {
  const cases = [
    {
      name: 'EURUSD 5 位',
      decimals: 5,
      firstPrice: 1.07754,
      secondPrice: 1.07766,
      expectedDelta: '+0.00012',
      labelPrice: 1.07754,
      expectedLabel: '1.07754',
    },
    {
      name: 'XAUUSD 3 位',
      decimals: 3,
      firstPrice: 2350.123,
      secondPrice: 2350.243,
      expectedDelta: '+0.120',
      labelPrice: 2350.1234,
      expectedLabel: '2350.123',
    },
    {
      name: '股票 2 位',
      decimals: 2,
      firstPrice: 12.34,
      secondPrice: 12.46,
      expectedDelta: '+0.12',
      labelPrice: 12.3456,
      expectedLabel: '12.35',
    },
  ] as const

  it.each(cases)('$name 信息线价差与价签取当前帧精度', (item) => {
    const context = createContext({ priceDecimals: item.decimals })
    const infoLine = createDrawingObject({
      id: 'info',
      kind: 'info-line',
      anchors: [
        { id: 'a', type: 'point', logicalIndex: 0, price: item.firstPrice },
        { id: 'b', type: 'point', logicalIndex: 1, price: item.secondPrice },
      ],
    })
    const priceLabel = createDrawingObject({
      id: 'price-label',
      kind: 'price-label',
      anchors: [{ id: 'a', type: 'point', logicalIndex: 0, price: item.labelPrice }],
    })
    const store = new DrawingStore({
      drawings$: createSignal<ReadonlyArray<DrawingObject>>([infoLine, priceLabel]),
      selectedDrawingIds$: createSignal<ReadonlyArray<string>>([]),
    })
    const definitions = new DrawingTypeRegistry()
    registerBuiltinDrawingTypes(definitions)
    const projection = projectDrawingsForFrame(
      store,
      definitions,
      createDrawingFrame(context, [infoLine, priceLabel]),
      snapshotOf(context),
    )
    const line = linePrimitives(projection.primitives).find((primitive) => primitive.text)
    expect(line?.text?.text).toContain(`${item.expectedDelta} (`)
    const label = projection.primitives.find((primitive) => primitive.kind === 'text')
    expect(label?.kind === 'text' ? label.text : null).toBe(item.expectedLabel)
  })
})
