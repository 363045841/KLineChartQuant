/**
 * 渲染相关测试共享夹具：Canvas2D stub、PaneInfo、PluginHost 与 RenderContext 工厂。
 * 仅供 __tests__ 消费；vitest 只收集 *.test.ts，本文件不会被当作测试。
 *
 * 约束：项目自有类型（PluginHost / PaneInfo / RenderContext）用 satisfies 全量约束，
 * 成员缺失在编译期暴露；DOM CanvasRenderingContext2D 无法完整实现，
 * 只在 createMockCanvasContext 内保留唯一一处集中强转。
 */
import { vi } from 'vitest'
import { createFrameCoordinates } from '@/engine/coordinates/impl/frameCoordinates.js'
import { projectFrameTimeTicks } from '@/engine/frame/impl/timeTicks.js'
import { getPhysicalKLineConfig } from '@/engine/viewport/klineConfig'
import { createKLineSlotGrid } from '@/engine/viewport/slotGrid'
import { bindRenderAxis } from '@/foundation/geometry/axisBinding.js'
import { createTimeFormatter } from '@/foundation/time/index.js'
import { resolveThemeColors } from '@/foundation/tokens/index.js'
import { ChartDataViewId } from '@/foundation/types/chartView'
import type {
  BoundRenderContext,
  IndicatorRenderStateReader,
  PaneAxisInfo,
  PaneInfo,
  PluginHost,
  RenderContext,
} from '@/plugin'
import { createCanvas2DRenderer } from '@/rendering/render/backend/createCanvas2DRenderer.js'
import { createScene } from '@/rendering/scene/createScene.js'
import type { KLineData } from '@/types/price'

/** 默认 K 线根数，覆盖指标预热窗口。 */
const DEFAULT_BAR_COUNT = 100

/** 渲染器迁移测试走真实 Scene 分发，避免用直接 paint 隐式绑定错误的目标。 */
export function paintTestLayer(
  layer: import('@/rendering/scene/types.js').Layer<RenderContext>,
  context: RenderContext,
): void {
  const scene = createScene<RenderContext>()
  scene.addLayer(layer)
  scene.paint({
    panes: [
      {
        paneId: context.pane.id,
        context,
        renderer: context.sceneRenderer ?? createCanvas2DRenderer(),
        targets: {
          main: context.ctx,
          drawing: context.drawingCtx ?? null,
          overlay: context.overlayCtx ?? null,
        },
        bounds: { width: context.paneWidth, height: context.pane.height },
        dpr: context.dpr,
        frameNumber: 0,
        deltaMs: 0,
        clear: true,
      },
    ],
  })
}

/** 构造递增的默认 K 线序列，时间基准与渲染器用例保持一致。 */
export function createKLineData(length = DEFAULT_BAR_COUNT): KLineData[] {
  return Array.from({ length }, (_, i) => ({
    timestamp: 1_000_000_000_000 + i * 60_000,
    open: 100 + i,
    high: 101 + i,
    low: 99 + i,
    close: 100 + i,
    volume: 1000 + i * 100,
  }))
}

/** 共享 Canvas2D stub：额外暴露 stroke 观测记录，便于绘制断言。 */
export interface MockCanvasContext extends CanvasRenderingContext2D {
  /** 每次 stroke() 触发时的 lineWidth 快照。 */
  strokeLineWidths: number[]
  /** 每次 stroke() 触发时的路径点快照（深拷贝）。 */
  strokedPaths: Array<Array<{ x: number; y: number }>>
  /** stroke() 时已设置非空 lineDash 的路径点快照（深拷贝）。 */
  dashedPaths: Array<Array<{ x: number; y: number }>>
}

/** Canvas2D stub 的差异项；GPU 后端用例需要 ownerDocument 与画布物理尺寸。 */
export interface MockCanvasContextOptions {
  readonly canvas?: { width: number; height: number; ownerDocument: Document | null }
}

/**
 * 构造绘制路径可观测的 Canvas2D stub。
 * 所有绘图方法均为 vi.fn；stroke 会记录 lineWidth 与路径，供绘制序列断言。
 * 目标画布默认是 800×600 的物理尺寸；GPU 后端用例可传入物理尺寸与 ownerDocument。
 */
export function createMockCanvasContext(options: MockCanvasContextOptions = {}): MockCanvasContext {
  let path: Array<{ x: number; y: number }> = []
  let lineDash: number[] = []
  const strokeLineWidths: number[] = []
  const strokedPaths: Array<Array<{ x: number; y: number }>> = []
  const dashedPaths: Array<Array<{ x: number; y: number }>> = []
  const snapshot = () => path.map((point) => ({ ...point }))

  const ctx = {
    // 部分渲染器通过 ctx.canvas.width 读取画布尺寸，这里给出最小可用画布描述。
    canvas: options.canvas ?? { width: 800, height: 600 },
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    setTransform: vi.fn(),
    resetTransform: vi.fn(),
    transform: vi.fn(),
    beginPath: vi.fn(() => {
      path = []
    }),
    closePath: vi.fn(),
    moveTo: vi.fn((x: number, y: number) => path.push({ x, y })),
    lineTo: vi.fn((x: number, y: number) => path.push({ x, y })),
    bezierCurveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    stroke: vi.fn(function (this: { lineWidth: number }) {
      strokeLineWidths.push(this.lineWidth)
      strokedPaths.push(snapshot())
      if (lineDash.length > 0) dashedPaths.push(snapshot())
    }),
    fill: vi.fn(),
    clip: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    clearRect: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    measureText: vi.fn(() => ({ width: 50 })),
    setLineDash: vi.fn((dash: number[]) => {
      lineDash = dash
    }),
    getLineDash: vi.fn(() => lineDash),
    createLinearGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createRadialGradient: vi.fn(() => ({ addColorStop: vi.fn() })),
    createPattern: vi.fn(() => null),
    drawImage: vi.fn(),
    getImageData: vi.fn(),
    putImageData: vi.fn(),
    strokeStyle: '',
    fillStyle: '',
    lineWidth: 1,
    lineDashOffset: 0,
    lineJoin: 'miter',
    lineCap: 'butt',
    miterLimit: 10,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    direction: 'inherit',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    shadowBlur: 0,
    shadowColor: '',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    filter: 'none',
    imageSmoothingEnabled: true,
    getTransform: vi.fn(() => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 })),
    strokeLineWidths,
    strokedPaths,
    dashedPaths,
  }

  return ctx as unknown as MockCanvasContext
}

/** 默认 PaneInfo 能力开关（price 角色）。 */
const DEFAULT_PANE_CAPABILITIES: PaneInfo['capabilities'] = {
  supportsPriceTranslate: true,
}

/** 默认 PaneInfo Y 轴，价格与像素按 10:1 线性映射。 */
const DEFAULT_PANE_Y_AXIS: PaneAxisInfo = {
  priceToY: (price) => price * 10,
  yToPrice: (y) => y / 10,
  getContentTop: () => 0,
  getContentBottom: () => 200,
  getContentHeight: () => 200,
  getDisplayRange: () => ({ minPrice: 0, maxPrice: 200 }),
  getScaleType: () => 'linear',
  isLogScale: () => false,
  getBasePrice: () => null,
  toPercent: (price) => price,
  fromPercent: (pct) => pct,
  getDisplayPercentRange: () => ({ minPct: 0, maxPct: 100 }),
}

/** PaneInfo 夹具入参：yAxis 只声明差异项，不进入 PaneInfo。 */
export interface MockPaneInfoOverrides
  extends Partial<Omit<PaneInfo, 'axes' | 'axis' | 'objectAxis' | 'primaryAxisId'>> {
  /** 明确声明测试坐标映射的轴身份；未声明的轴查询必须失败。 */
  axisIds?: ReadonlyArray<string>
  yAxis?: Partial<PaneAxisInfo>
  axes?: ReadonlyArray<{ readonly axisId: string; readonly yAxis: PaneAxisInfo }>
  axis?: (axisId: string) => PaneAxisInfo
  objectAxis?: (objectId: string) => string | null
  primaryAxisId?: string | null
}

/** 构造完整 PaneInfo，只覆盖调用方声明的字段。 */
export function createMockPaneInfo(overrides: MockPaneInfoOverrides = {}): PaneInfo {
  const { yAxis, axes, axis, axisIds, objectAxis, primaryAxisId, ...rest } = overrides
  const resolvedAxis = { ...DEFAULT_PANE_Y_AXIS, ...yAxis }
  const declaredAxes =
    axes ?? (axisIds ?? ['main']).map((axisId) => ({ axisId, yAxis: resolvedAxis }))
  return {
    id: 'main',
    capabilities: { ...DEFAULT_PANE_CAPABILITIES },
    top: 0,
    height: 200,
    ...rest,
    primaryAxisId: primaryAxisId ?? declaredAxes[0]?.axisId ?? null,
    axes: declaredAxes,
    axis:
      axis ??
      ((axisId) => {
        const found = declaredAxes.find((entry) => entry.axisId === axisId)
        if (!found) throw new Error(`测试未声明目标轴：${axisId}`)
        return found.yAxis
      }),
    // 默认全部对象绑定主轴，与"绘图借用已有轴"的投影一致。
    objectAxis: objectAxis ?? (() => declaredAxes[0]?.axisId ?? null),
  } satisfies PaneInfo
}

/** RenderContext 夹具入参：pane 允许只声明差异项。 */
export interface MockRenderContextOverrides
  extends Partial<Omit<RenderContext, 'pane' | 'coordinates'>> {
  pane?: MockPaneInfoOverrides
}

/** 构造完整 RenderContext，只覆盖调用方声明的字段。 */
export function createMockRenderContext(overrides: MockRenderContextOverrides = {}): RenderContext {
  const { pane, ...rest } = overrides
  const data = rest.data ?? createKLineData()
  const count = data.length
  // 帧级物理宽度与帧准备阶段同源，避免夹具硬编码出与 kWidth/dpr 组合不一致的值。
  const kWidth = rest.kWidth ?? 6
  const kGap = rest.kGap ?? 2
  const dpr = rest.dpr ?? 1
  const scrollLeft = rest.scrollLeft ?? 0
  const paneWidth = rest.paneWidth ?? 800
  const period = rest.period ?? 'D'
  const formatter = rest.displayTimeFormatter ?? createTimeFormatter('UTC')
  const grid = createKLineSlotGrid(kWidth, kGap, dpr)
  const { kWidthPx } = getPhysicalKLineConfig(kWidth, kGap, dpr)
  const paneInfo = createMockPaneInfo(pane)
  const defaults = {
    ctx: createMockCanvasContext(),
    data,
    period,
    dataView: ChartDataViewId.KLine,
    pane: paneInfo,
    priceDecimals: 2,
    // 价格序列按 Pane 内容判定：夹具里只有价格 Pane 承载主序列。
    hasPriceSeries: true,
    range: { start: 0, end: count },
    scrollLeft,
    slotGrid: grid,
    kWidth,
    kGap,
    dpr,
    kWidthPx,
    paneWidth,
    kLinePositions: data.map((_, i) => i * 8),
    kLineCenters: data.map((_, i) => i * 8 + 4),
    viewport: { scrollLeft, plotWidth: paneWidth, plotHeight: 200 },
    yAxisRanges: [],
    xAxisRanges: [],
    displayTimeFormatter: formatter,
    timeTicks: projectFrameTimeTicks({
      data,
      grid,
      scrollLeft,
      plotWidth: paneWidth,
      period,
      timeZone: formatter.timeZone,
    }),
    theme: 'light',
  } satisfies Omit<RenderContext, 'coordinates'>
  const resolved = { ...defaults, ...rest }
  const primaryAxisId = resolved.pane.primaryAxisId
  if (primaryAxisId === null) throw new Error('测试上下文缺少窗格主轴')
  const priceAxis = resolved.pane.axis(primaryAxisId)
  return {
    ...resolved,
    coordinates: createFrameCoordinates({
      data: resolved.data,
      range: resolved.range,
      kLineCenters: resolved.kLineCenters,
      scrollLeft: resolved.scrollLeft,
      dpr: resolved.dpr,
      kWidth: resolved.kWidth,
      kGap: resolved.kGap,
      dataView: resolved.dataView,
      priceAxis,
    }),
  }
}

/** 把 mock 上下文绑定到窗格主轴（或指定轴），供只接受绑定上下文的绘制器使用。 */
export function createMockBoundRenderContext(
  overrides: MockRenderContextOverrides = {},
  axisId?: string,
): BoundRenderContext {
  const context = createMockRenderContext(overrides)
  const target = axisId ?? context.pane.primaryAxisId
  if (target === null) throw new Error('测试上下文缺少窗格主轴')
  return bindRenderAxis(context, target)
}

/** 构造只按 instanceId 命中状态的帧上下文，覆盖项声明差异。 */
export function createContextWithInstanceState<T>(
  ctx: CanvasRenderingContext2D,
  instanceId: string,
  state: T | undefined,
  overrides: MockRenderContextOverrides = {},
): RenderContext {
  return createMockRenderContext({
    ctx,
    indicatorStateReader: createMockStateReader(instanceId, state),
    ...overrides,
  })
}

/** 构造完整 PluginHost，只覆盖调用方声明的字段；共享状态默认由内存 Map 承载。 */
function _createMockPluginHost(overrides: Partial<PluginHost> = {}): PluginHost {
  const sharedState = new Map<string, unknown>()
  return {
    events: {
      on: vi.fn(),
      off: vi.fn(),
      emit: vi.fn(),
      once: vi.fn(),
    },
    hooks: {
      tap: vi.fn(),
      untap: vi.fn(),
      call: vi.fn(async () => []),
      callSync: vi.fn(() => []),
    },
    getConfig: vi.fn(),
    setConfig: vi.fn(),
    getPlugin: vi.fn(),
    log: vi.fn(),
    setSharedState: vi.fn((namespace: string, state: unknown) => {
      sharedState.set(namespace, state)
    }),
    // biome-ignore lint/suspicious/noExplicitAny: 见 setSharedState
    getSharedState: vi.fn((namespace: string): any => sharedState.get(namespace)),
    clearSharedState: vi.fn((namespace: string) => {
      sharedState.delete(namespace)
    }),
    registerStateOwner: vi.fn(),
    clearByOwner: vi.fn(),
    registerService: vi.fn(),
    getService: vi.fn(() => undefined),
    ...overrides,
  } satisfies PluginHost
}

/** 构造只按 instanceId 命中返回的帧状态读取 stub。 */
export function createMockStateReader(
  instanceId: string,
  state?: unknown,
): IndicatorRenderStateReader {
  // biome-ignore lint/suspicious/noExplicitAny: vitest 无法把泛型 spy 赋给泛型方法，any 返回可保持可间谍性
  const get = vi.fn((key: string): any => (key === instanceId ? state : undefined))
  return { get } satisfies IndicatorRenderStateReader
}
