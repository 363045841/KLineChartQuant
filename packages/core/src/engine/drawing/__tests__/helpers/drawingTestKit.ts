/**
 * 绘图测试共享夹具：图元 / 绘图适配器 port 工厂、坐标与指针事件常量。
 * 仅供 __tests__ 下的绘图用例消费；vitest include 只收集 *.test.ts，本文件不会被当作测试。
 *
 * 约束：绘图适配器 port 属于项目自有类型，工厂用 satisfies 全量约束；
 * 测试只覆盖差异字段，成员缺失在编译期暴露，不再用 as 强转补齐。
 */
import { vi } from 'vitest'

import type {
  CreateDrawingInput,
  DrawingChartAdapter,
  DrawingDocumentPort,
  DrawingSessionPort,
  DrawingViewportPort,
  PaneLayoutInfo,
} from '@/controllers/types'
import { createMockRenderContext } from '@/engine/__tests__/helpers/renderTestKit.js'
import type { RenderContext } from '@/foundation/plugin/types.js'
import { createTimeFormatter } from '@/foundation/time/index.js'
import { createScriptColorResolver } from '@/foundation/tokens/scriptColorResolver.js'
import { lightTheme } from '@/foundation/tokens/theme-light.js'
import type { KLineData } from '@/foundation/types/price'
import { createDrawingFrame as createDrawingFrameSnapshot } from '../../geometry/impl/drawingFrame.js'
import { measureDrawingText } from '../../geometry/impl/textMeasure.js'
import { DrawingInteractionController } from '../../interaction/impl/interaction'
import type { DrawingToolId } from '../../interaction/impl/toolConfig'
import type { DrawingSnapIndicator, HitResult } from '../../interaction/types'
import type {
  ActiveMagnetMode,
  MagnetMode,
  MagnetSnapConfig,
  SnapIndicatorValue,
  SnapLine,
} from '../../magnet/types'
import type { DrawingProjection } from '../../shape/types'
import type {
  DrawingKind,
  DrawingObject,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../../types'

/** 绘图几何测试的屏幕投影回调；只声明单锚点的投影差异。 */
type ToScreen = (anchor: ResolvedDrawingAnchor) => { x: number; y: number }

/** 夹具的显示时间 formatter：固定 UTC，避免用例依赖宿主机时区。 */
const DISPLAY_TIME_FORMATTER = createTimeFormatter('UTC')

/**
 * 绘图几何测试的投影上下文；用例只声明 x/y 投影差异与当前轴是否为对数轴。
 *
 * @param toScreen 锚点 → 屏幕坐标的映射
 * @param isLogAxis 当前轴是否为对数轴；对数轴用例显式传 true
 * @returns 形状几何可消费的单轴投影
 */
export function createDrawingComputeContext(
  toScreen: ToScreen,
  isLogAxis = false,
): DrawingProjection {
  return {
    seriesData: [],
    plotWidth: 800,
    paneHeight: 400,
    scrollLeft: 0,
    isLogAxis,
    xOf: (index) => toScreen({ id: 'x', type: 'point', index, price: 0 }).x,
    yOf: (price) => toScreen({ id: 'y', type: 'point', index: 0, price }).y,
    measureText: measureDrawingText,
    // 夹具没有周期语义，坐标文字统一按日期显示；需要时期粒度时由用例覆盖。
    formatTime: (timestamp) => DISPLAY_TIME_FORMATTER.formatDate(timestamp),
  }
}

/** 索引 i → x = i*10，价格 p → y = 200 - p 的测试投影。 */
export function createLinearProjection(): DrawingProjection {
  return createDrawingComputeContext((anchor) => ({
    x: anchor.index * 10,
    y: 200 - (anchor.price ?? 0),
  }))
}

/** 构造已解析图元；只声明用例关心的锚点与参数。 */
export function createResolvedDrawing(
  kind: DrawingKind,
  anchors: ResolvedDrawingAnchor[],
  params: Record<string, unknown> = {},
): ResolvedDrawingObject {
  return {
    id: 'shape',
    kind,
    paneId: 'main',
    visible: true,
    anchors,
    params,
    style: { stroke: '#2962ff' },
  }
}

/** 绘图帧夹具的共享轴身份：图元不再独占轴，全部借用它。 */
export const DRAWING_FRAME_AXIS_ID = 'main'

/** 几何夹具显式声明对象坐标；不执行投影，也不从被测 Store 自动补齐绑定。 */
export function createDrawingFrame(
  context: RenderContext,
  drawings: ReadonlyArray<Pick<DrawingObject, 'id' | 'ownerId'>>,
): RenderContext {
  // 夹具只有一个 Pane 轴：所有图元共享它，与"绘图借用已有轴"的投影一致。
  const axisId = DRAWING_FRAME_AXIS_ID
  const sourceAxis = context.pane.axis(axisId)
  const axes = [{ axisId, yAxis: sourceAxis }]
  const pane = {
    ...context.pane,
    primaryAxisId: axisId,
    axes,
    axis: (requested: string) => {
      if (requested !== axisId) throw new Error(`测试没有安装对象轴 ${requested}`)
      return sourceAxis
    },
    objectAxis: () => axisId,
  }
  return { ...context, pane }
}

/** 测试图元默认描边色。 */
const TEST_STROKE = '#2962ff'

/** 构造最小绘图图元，只声明用例关心的字段差异。 */
export function createDrawingObject(
  overrides: Partial<DrawingObject> & Pick<DrawingObject, 'id'>,
): DrawingObject {
  return {
    kind: 'horizontal-line',
    paneId: 'main',
    visible: true,
    anchors: [],
    params: {},
    style: { stroke: TEST_STROKE },
    ...overrides,
  } satisfies DrawingObject
}

/** 构造本体命中：默认整图 + move 光标，背景位恒为 false。 */
export function bodyHit(
  drawing: DrawingObject,
  target: HitResult['target'] = { type: 'all' },
  cursor: HitResult['cursor'] = 'move',
): HitResult {
  return { drawing, target, cursor, isBackground: false }
}

/** 构造背景填充命中：目标固定为整图，光标保持默认。 */
export function backgroundHit(drawing: DrawingObject): HitResult {
  return { drawing, target: { type: 'all' }, cursor: 'default', isBackground: true }
}

/** 构造最小趋势线图元（工作副本 / 帧投影用例共用）。 */
export function createTrendLine(id: string, overrides: Partial<DrawingObject> = {}): DrawingObject {
  return createDrawingObject({ id, kind: 'trend-line', ...overrides })
}

/** 四 Bar 时间轴用例共用的时间戳。 */
export const FOUR_BAR_TIMESTAMPS = [500, 1_000, 1_500, 2_000]

/**
 * 构造四 Bar 时间轴 adapter。
 * 坐标约定：索引 i → x = i*10+5，价格 → y = 200 - price；overrides 覆盖价格轴等差异。
 */
export function createFourBarTimelineAdapter(
  overrides: Partial<DrawingViewportPort> = {},
): DrawingChartAdapter {
  return createDrawingAdapter({
    viewport: {
      getDrawingData: () => FOUR_BAR_TIMESTAMPS.map((timestamp) => ({ timestamp })),
      getDrawingTimestampAtLogicalIndex: (index) => (index >= 0 ? (index + 1) * 500 : null),
      getLogicalIndexAtTimestamp: (timestamp) => {
        const index = FOUR_BAR_TIMESTAMPS.indexOf(timestamp)
        return index >= 0 ? index : null
      },
      ...overrides,
    },
  })
}

/** 构造平滑顶底图元：0/1 为斜线两端，2/3 为水平线两端。 */
export function createFlatLineDrawing(overrides: Partial<DrawingObject> = {}): DrawingObject {
  return createDrawingObject({
    id: 'flat',
    kind: 'flat-line',
    anchors: [
      { id: 'a', type: 'point', time: 500, price: 100 },
      { id: 'b', type: 'point', time: 1_000, price: 140 },
      { id: 'h1', type: 'point', time: 500, price: 60 },
      { id: 'h2', type: 'point', time: 1_000, price: 60 },
    ],
    ...overrides,
  })
}

/** 构造不相交通道图元：0/1 为第一条线，2/3 为第二条线（同 X 反向配对）。 */
export function createDisjointChannelDrawing(
  overrides: Partial<DrawingObject> = {},
): DrawingObject {
  return createDrawingObject({
    id: 'disjoint',
    kind: 'disjoint-channel',
    anchors: [
      { id: 'p0', type: 'point', time: 500, price: 100 },
      { id: 'p1', type: 'point', time: 1_000, price: 140 },
      { id: 'p2', type: 'point', time: 1_000, price: 20 },
      { id: 'p3', type: 'point', time: 500, price: 60 },
    ],
    ...overrides,
  })
}

/** 构造平行通道图元：0/1 为第一条线，2/3 为第二条线。 */
export function createParallelChannelDrawing(
  overrides: Partial<DrawingObject> = {},
): DrawingObject {
  return createDrawingObject({
    id: 'channel',
    kind: 'parallel-channel',
    anchors: [
      { id: 'a', type: 'point', time: 500, price: 100 },
      { id: 'b', type: 'point', time: 1_000, price: 140 },
      { id: 'c', type: 'point', time: 500, price: 60 },
      { id: 'd', type: 'point', time: 1_000, price: 100 },
    ],
    ...overrides,
  })
}

/** 构造矩形图元：四角顺时针（左上、右上、右下、左下）。 */
export function createRectangleDrawing(overrides: Partial<DrawingObject> = {}): DrawingObject {
  return createDrawingObject({
    id: 'rect',
    kind: 'rectangle',
    anchors: [
      { id: 'tl', type: 'point', time: 500, price: 140 },
      { id: 'tr', type: 'point', time: 1_000, price: 140 },
      { id: 'br', type: 'point', time: 1_000, price: 60 },
      { id: 'bl', type: 'point', time: 500, price: 60 },
    ],
    ...overrides,
  })
}

/** 命中 / 拖拽测试所需的最小容器，局部坐标原点在左上角。 */
export const CONTAINER = {
  getBoundingClientRect: () => ({ left: 0, top: 0 }),
} as HTMLElement

/** 指针事件的坐标与修饰键。 */
export interface PointerInput {
  clientX: number
  clientY: number
  ctrlKey?: boolean
  shiftKey?: boolean
  metaKey?: boolean
}

/** 构造指针事件，未指定的修饰键默认 false。 */
export function createPointerEvent(input: PointerInput): PointerEvent {
  return {
    clientX: input.clientX,
    clientY: input.clientY,
    ctrlKey: input.ctrlKey ?? false,
    shiftKey: input.shiftKey ?? false,
    metaKey: input.metaKey ?? false,
  } as PointerEvent
}

/** 构造 pointerdown 指针事件。 */
export function pointerDown(
  x: number,
  y: number,
  modifiers: Omit<PointerInput, 'clientX' | 'clientY'> = {},
): PointerEvent {
  return createPointerEvent({ clientX: x, clientY: y, ...modifiers })
}

/** 构造 pointermove 指针事件。 */
export function pointerMove(
  x: number,
  y: number,
  modifiers: Omit<PointerInput, 'clientX' | 'clientY'> = {},
): PointerEvent {
  return createPointerEvent({ clientX: x, clientY: y, ...modifiers })
}

// ---- 绘图控制器私有协作者替身 ----

/** 绘图控制器用例可替换的私有协作者：命中器与拖拽处理器。 */
export interface DrawingControllerInternals {
  hitTester: {
    hitTest: ReturnType<typeof vi.fn>
    getDrawingLineSegments: ReturnType<typeof vi.fn>
    findLabelTarget: ReturnType<typeof vi.fn>
  }
  dragHandler: {
    isDragging: ReturnType<typeof vi.fn>
    getDraggingDrawingIds: ReturnType<typeof vi.fn>
    getAngleLockOrigin: ReturnType<typeof vi.fn>
    getSnapIndicator: ReturnType<typeof vi.fn>
    startDrag: ReturnType<typeof vi.fn>
    handleDragMove: ReturnType<typeof vi.fn>
    endDrag: ReturnType<typeof vi.fn>
  }
}

/** 拖拽处理器替身的返回值差异；只覆盖用例关心的部分。 */ export interface DragHandlerStubOptions {
  /** 命中器命中结果；null 表示空白处。 */
  hit: HitResult | null
  /** 正在拖拽的图元 id；`isDragging` 由此推导。 */
  draggingIds?: ReadonlyArray<string>
  /** 拖拽移动后的图元快照；缺省按原 id 返回同一图元。 */
  movedDrawings?: ReadonlyArray<DrawingObject>
  /** 覆盖 startDrag；用于断言入参。 */
  startDrag?: ReturnType<typeof vi.fn>
  /** 覆盖标签热点命中；用于断言就地编辑候选集合。 */
  findLabelTarget?: ReturnType<typeof vi.fn>
}

/**
 * 替换 DrawingInteractionController 的私有协作者（命中器 / 拖拽处理器）。
 * 命中器可选暴露 getDrawingLineSegments，供框选用例注入线段。
 */
export function stubDrawingControllerInternals(
  controller: object,
  options: DragHandlerStubOptions,
): DrawingControllerInternals {
  const startDrag = options.startDrag ?? vi.fn()
  const draggingIds = options.draggingIds ?? []
  const movedDrawings = options.movedDrawings ?? []
  const internals = controller as unknown as DrawingControllerInternals
  internals.hitTester = {
    hitTest: vi.fn(() => options.hit),
    getDrawingLineSegments: vi.fn(() => []),
    findLabelTarget: options.findLabelTarget ?? vi.fn(() => null),
  }
  internals.dragHandler = {
    isDragging: vi.fn(() => draggingIds.length > 0),
    getDraggingDrawingIds: vi.fn(() => draggingIds),
    getAngleLockOrigin: vi.fn<() => null>(() => null),
    getSnapIndicator: vi.fn<() => DrawingSnapIndicator | null>(() => null),
    startDrag,
    handleDragMove: vi.fn(() => movedDrawings),
    endDrag: vi.fn(),
  }
  return internals
}

// ---- 磁吸坐标系夹具 ----
// Bar i 占 [i*10, i*10+10)，中心 x=i*10+5；价格↔Y 线性映射 y = 200 - price。
// 索引 1 为目标 Bar：open=100 high=120 low=80 close=110（屏幕 y：high=80 low=120 open=100 close=90）。

/** 三根 K 线数据；相邻 Bar 取远离目标的价格避免歧义。 */
export const OHLC_BARS = [
  { timestamp: 500, open: 50, high: 60, low: 40, close: 55 },
  { timestamp: 1000, open: 100, high: 120, low: 80, close: 110 },
  { timestamp: 1500, open: 200, high: 220, low: 180, close: 210 },
]

/** OHLC_BARS 对应的 Bar 时间戳。 */
const BAR_TIMESTAMPS = [500, 1000, 1500]

/** 磁吸夹具的目标 Bar 与 Pane 布局（pane 局部坐标）。 */
export const MAGNET_PANE: PaneLayoutInfo = {
  paneId: 'main',
  top: 0,
  height: 200,
  isLogAxis: false,
}

/** 磁吸夹具的价格→Y 映射。 */
const priceToY = (_paneId: string, price: number) => 200 - price

/** 磁吸夹具的 Y→价格映射。 */
const yToPrice = (_paneId: string, y: number) => 200 - y

/**
 * 构造完整的绘图文档 port。
 * 选择集合与工具状态默认由内存变量承载，可被子用例通过 overrides 覆盖。
 */
function createDrawingDocumentPort(
  drawings: ReadonlyArray<DrawingObject> = [],
  overrides: Partial<DrawingDocumentPort> = {},
): DrawingDocumentPort {
  let selectedIds: ReadonlyArray<string> = []
  let toolId: DrawingToolId = 'cursor'
  let magnetMode: MagnetMode = 'off'
  let continuousDrawing = false
  return {
    replaceDrawings: vi.fn(),
    getFullDrawings: () => drawings,
    createDrawing: vi.fn(() => createDrawingObject({ id: 'created' })),
    duplicateDrawings: vi.fn(() => []),
    updateDrawing: vi.fn(() => null),
    commitDrawingDrag: vi.fn(() => null),
    commitDrawingDrags: vi.fn(() => []),
    getDrawingSettings: vi.fn(() => ({
      schema: { fields: [] },
      values: {},
      mixed: new Set<string>(),
    })),
    applyDrawingSettings: vi.fn(() => []),
    beginDrawingSettingsPreview: vi.fn(),
    previewDrawingSettings: vi.fn(() => []),
    commitDrawingSettingsPreview: vi.fn(),
    cancelDrawingSettingsPreview: vi.fn(),
    isDrawingSettingsPreviewing: vi.fn(() => false),
    removeDrawing: vi.fn(() => false),
    removeBatch: vi.fn(() => false),
    clearDrawings: vi.fn(),
    setSelectedDrawingIds: vi.fn((ids: ReadonlyArray<string>) => {
      selectedIds = [...ids]
    }),
    getSelectedDrawingIds: () => selectedIds,
    setDrawingToolId: vi.fn((next: DrawingToolId) => {
      toolId = next
    }),
    getDrawingToolId: () => toolId,
    getDrawingToolbar: () => ({
      tool: toolId,
      groupMemory: {},
      magnetMode,
      continuousDrawing,
      globalDrawingLock: false,
    }),
    getMagnetMode: () => magnetMode,
    isContinuousDrawing: () => continuousDrawing,
    setMagnetMode: vi.fn((mode: MagnetMode) => {
      magnetMode = mode
    }),
    setContinuousDrawing: vi.fn((enabled: boolean) => {
      continuousDrawing = enabled
    }),
    isGlobalDrawingLocked: () => false,
    ...overrides,
  } satisfies DrawingDocumentPort
}

/**
 * 构造完整的绘图视口 port。
 * 默认坐标以 OHLC_BARS 为准：Bar 中心 x=i*10+5，价格↔Y 线性映射 y=200-price。
 */
export function createDrawingViewportPort(
  overrides: Partial<DrawingViewportPort> = {},
): DrawingViewportPort {
  const port: DrawingViewportPort = {
    // 夹具只有一个 Pane 轴，图元绑定它就是默认坐标系。
    getCoordinates: (paneId) => {
      const pane = port.getPaneInfo(paneId)
      const viewport = port.getViewport()
      if (!pane || !viewport) return null
      const data = port
        .getDrawingData()
        .map(({ timestamp }) => ({ timestamp, open: 1, high: 1, low: 1, close: 1 }))
      const metrics = port.getKWidthKGap()
      const dpr = port.getCurrentDpr()
      if (!metrics || dpr === null) return null
      const { kWidth, kGap } = metrics
      return createMockRenderContext({
        data,
        range: { start: 0, end: data.length },
        dataView: port.getDrawingWorkspaceId(),
        kWidth,
        kGap,
        dpr,
        kLineCenters: data.map((_, index) => port.getXAtLogicalIndex(index) ?? Number.NaN),
        pane: {
          id: paneId,
          top: pane.top,
          height: pane.height,
          yAxis: {
            priceToY: (price) => port.priceToY(paneId, price),
            yToPrice: (y) => port.yToPrice(paneId, y),
          },
        },
      }).coordinates
    },
    getViewport: () => ({ scrollLeft: 0, plotWidth: 300, plotHeight: 240 }),
    getKWidthKGap: () => ({ kWidth: 8, kGap: 2 }),
    getCurrentDpr: () => 1,
    getData: () => OHLC_BARS,
    getDrawingData: () => OHLC_BARS,
    getLogicalIndexAtX: (x: number) => Math.floor(x / 10),
    getXAtLogicalIndex: (index: number) => index * 10 + 5,
    // 测试市场提供明确的连续交易日历，未来坐标无需在测试中另写换算算法。
    getDrawingTimestampAtLogicalIndex: (index: number) => (index >= 0 ? (index + 1) * 500 : null),
    getLogicalIndexAtTimestamp: (timestamp: number) => {
      const index = BAR_TIMESTAMPS.indexOf(timestamp)
      return index >= 0 ? index : null
    },
    getDrawingWorkspaceId: () => 'kline',
    getDrawingSymbolKey: () => undefined,
    getDrawingPeriod: () => 'D',
    getDrawingFrame: (paneId) => {
      const pane = port.getPaneInfo(paneId)
      const viewport = port.getViewport()
      const coordinates = port.getCoordinates(paneId)
      if (!pane || !viewport || !coordinates) return null
      return createDrawingFrameSnapshot({
        plotWidth: viewport.plotWidth,
        paneHeight: pane.height,
        scrollLeft: viewport.scrollLeft,
        range: { start: 0, end: port.getDrawingData().length },
        period: port.getDrawingPeriod(),
        seriesData: port.getData(),
        displayTimeFormatter: DISPLAY_TIME_FORMATTER,
        measureText: measureDrawingText,
        colorResolver: port.getDrawingColorResolver(),
        axisFor: () => ({ axisId: 'main', coordinates, isLogAxis: pane.isLogAxis }),
      })
    },
    priceToY,
    yToPrice,
    getPaneInfo: () => ({ paneId: 'main', top: 0, height: 240, isLogAxis: false }),
    getPaneAtY: () => ({ paneId: 'main', top: 0, height: 240, isLogAxis: false }),
    getSnapLines: () => [],
    getIndicatorValues: () => [],
    // 命中路径的颜色边界：测试固定用亮色主题，别名为真实色值。
    getDrawingColorResolver: () => createScriptColorResolver(lightTheme.colors),
    ...overrides,
  } satisfies DrawingViewportPort
  return port
}

/** 构造完整的绘图会话 port。 */
function createDrawingSessionPort(overrides: Partial<DrawingSessionPort> = {}): DrawingSessionPort {
  return { requestDraw: vi.fn(), ...overrides } satisfies DrawingSessionPort
}

/** 绘图适配器三条 port 的可选差异。 */
export interface DrawingAdapterOverrides {
  document?: Partial<DrawingDocumentPort>
  viewport?: Partial<DrawingViewportPort>
  session?: Partial<DrawingSessionPort>
}

/** 组合三个 port 的完整绘图适配器；只覆盖调用方声明的差异。 */
export function createDrawingAdapter(
  overrides: DrawingAdapterOverrides = {},
  drawings: ReadonlyArray<DrawingObject> = [],
): DrawingChartAdapter {
  return {
    ...createDrawingDocumentPort(drawings, overrides.document),
    ...createDrawingViewportPort(overrides.viewport),
    ...createDrawingSessionPort(overrides.session),
  } satisfies DrawingChartAdapter
}

/**
 * 构造磁吸路径最小 adapter。
 * 返回落图元（createDrawing）与拖拽提交（commitDrawingDrag）探针，dragHandler 用例可只取 adapter。
 */
export function createMagnetAdapter(
  tool: DrawingToolId = 'cursor',
  drawings: DrawingObject[] = [],
) {
  const createDrawing = vi.fn((_input: CreateDrawingInput) =>
    createDrawingObject({ id: 'created' }),
  )
  const commitDrawingDrag = vi.fn(() => null)
  const documentPort = createDrawingDocumentPort(drawings, {
    getDrawingToolId: () => tool,
    createDrawing,
    commitDrawingDrag,
  })
  const adapter = {
    ...documentPort,
    ...createDrawingViewportPort({
      getViewport: () => ({ scrollLeft: 0, plotWidth: 100, plotHeight: 200 }),
      getPaneInfo: () => MAGNET_PANE,
      getPaneAtY: () => MAGNET_PANE,
    }),
  } satisfies DrawingChartAdapter
  return { adapter, createDrawing, commitDrawingDrag }
}

/** 单锚点趋势线：锚点屏幕位置 (15, 90)（Bar 1 中心、价格 110）。 */
export function createAnchorDragDrawing(): DrawingObject {
  return createDrawingObject({
    id: 'd1',
    kind: 'trend-line',
    anchors: [{ id: 'a0', type: 'point', time: 1000, price: 110 }],
  })
}

/**
 * 构造磁吸用例的交互控制器与落图元 / 拖拽提交探针。
 * @param mode 初始磁吸档位
 * @param tool 当前绘图工具（默认 h-ray，单锚点便于一次点击成图）
 * @param drawings 已存在的图元（编辑路径用例传入）
 */
export function createMagnetController(
  mode: MagnetMode,
  tool: DrawingToolId = 'horizontal-ray',
  drawings: DrawingObject[] = [],
) {
  const { adapter, createDrawing, commitDrawingDrag } = createMagnetAdapter(tool, drawings)
  const controller = new DrawingInteractionController(adapter)
  controller.setMagnetMode(mode)
  return { controller, adapter, createDrawing, commitDrawingDrag }
}

/** 构造 snapPointer 纯函数最小 adapter；viewport 用于覆盖索引 / 中心解析。 */
export function createMagnetSnapAdapter(
  bars: ReadonlyArray<KLineData> = OHLC_BARS,
  viewport: Partial<DrawingViewportPort> = {},
): DrawingChartAdapter {
  return createDrawingAdapter({ viewport: { getData: () => bars, ...viewport } })
}

/**
 * 磁吸配置夹具：默认没有图元线与指标值，用例只声明差异。
 * 候选源与排除集合是配置的一部分，避免每个用例自己拼一份结构。
 */
export function createMagnetConfig(
  mode: ActiveMagnetMode,
  options: {
    lines?: ReadonlyArray<SnapLine>
    indicatorValues?: ReadonlyArray<SnapIndicatorValue>
    excludeDrawingIds?: ReadonlyArray<string>
  } = {},
): MagnetSnapConfig {
  const { lines = [], indicatorValues = [], excludeDrawingIds = [] } = options
  return {
    mode,
    excludeDrawingIds,
    sources: {
      getLines: () => lines,
      getIndicatorValues: () => indicatorValues,
    },
  }
}

/** 选择 / 命中路径 adapter 的可选差异。 */
export interface SelectionAdapterOptions {
  tool?: 'cursor' | 'box-select'
  paneTop?: number
  paneHeight?: number
  plotHeight?: number
  /** 全局绘图锁定状态；为 true 时冻结全部图元移动。 */
  globalLocked?: boolean
}

/** 构造选择与命中路径最小 adapter，返回选择写入探针。 */
export function createSelectionAdapter(
  drawings: ReadonlyArray<DrawingObject>,
  options: SelectionAdapterOptions = {},
) {
  const {
    tool = 'cursor',
    paneTop = 0,
    paneHeight = 100,
    plotHeight = 100,
    globalLocked = false,
  } = options
  const pane: PaneLayoutInfo = {
    paneId: 'main',
    top: paneTop,
    height: paneHeight,
    isLogAxis: false,
  }
  const documentPort = createDrawingDocumentPort(drawings, {
    getDrawingToolId: () => tool,
    isGlobalDrawingLocked: () => globalLocked,
  })
  const adapter = {
    ...documentPort,
    ...createDrawingViewportPort({
      getViewport: () => ({ scrollLeft: 0, plotWidth: 100, plotHeight }),
      getPaneAtY: () => pane,
      getPaneInfo: () => pane,
      priceToY: (_paneId, price) => price,
      yToPrice: (_paneId: string, y: number) => y,
    }),
  } satisfies DrawingChartAdapter
  return { adapter, setSelectedDrawingIds: documentPort.setSelectedDrawingIds }
}

/** 绘图落点 / 创建 / 预览用例 adapter 的差异项。 */
export interface PlacementAdapterOptions {
  /** 当前绘图工具 id，决定 onPointerDown / onPointerMove 走哪条分支。 */
  tool: DrawingToolId
  /** 落点所属 Pane 的布局。 */
  pane: PaneLayoutInfo
  /** 绘图区宽度。 */
  plotWidth: number
  /** 绘图区高度。 */
  plotHeight: number
  document?: Partial<DrawingDocumentPort>
  session?: Partial<DrawingSessionPort>
}

/**
 * 可反向投影的落点 adapter：单 Pane 100×100，逻辑索引、屏幕 X 与时间戳 1:1，Y 即价格。
 *
 * 锚点能投影回原点击位置，供「先落一个点、再以它为参考」的路径（锁角等）使用。
 * 锁角和普通落点共用同一个真实坐标服务夹具。
 */
export function createAngleLockAdapter(
  tool: DrawingToolId,
  document: Partial<DrawingDocumentPort> = {},
  drawings: ReadonlyArray<DrawingObject> = [],
): DrawingChartAdapter {
  return createPlacementAdapter(
    {
      tool,
      document,
      pane: { paneId: 'main', top: 0, height: 100, isLogAxis: false },
      plotWidth: 100,
      plotHeight: 100,
    },
    drawings,
  )
}

/** 锁角用例的像素级时间轴：索引 i 对应时间戳 i，保证落点与锚点投影一一对应。 */
const PIXEL_TIMELINE = Array.from({ length: 200 }, (_, index) => ({ timestamp: index }))

/**
 * 构造绘图落点 / 创建 / 预览用例的完整 adapter：单 Pane、扁平坐标（y 即价格）。
 * 与选择用例的 createSelectionAdapter 相比，多出工具 id 与逻辑索引的显式声明。
 * 价格映射必须双向一致：anchorToScreen 与 yToPrice 共用同一把尺子。
 */
export function createPlacementAdapter(
  options: PlacementAdapterOptions,
  drawings: ReadonlyArray<DrawingObject> = [],
): DrawingChartAdapter {
  return createDrawingAdapter(
    {
      document: { getDrawingToolId: () => options.tool, ...options.document },
      viewport: {
        getViewport: () => ({
          scrollLeft: 0,
          plotWidth: options.plotWidth,
          plotHeight: options.plotHeight,
        }),
        getPaneAtY: () => options.pane,
        getPaneInfo: () => options.pane,
        getDrawingData: () => PIXEL_TIMELINE,
        getLogicalIndexAtX: (x) => Math.round(x),
        getXAtLogicalIndex: (index) => index,
        getDrawingTimestampAtLogicalIndex: (index) => index,
        priceToY: (_paneId: string, price: number) => price,
        yToPrice: (_paneId: string, y: number) => y,
      },
      session: options.session,
    },
    drawings,
  )
}
