/** 将当前 Pane 的绘图一次性投影为图元和轴装饰数据。 */

import { isDrawingInteractive } from '@363045841yyt/klinechart-plot-contracts'
import type { AxisLabel } from '@/engine/axisLabels/index.js'
import { type PrimaryRendererType, resolveChartWorkspaceId } from '@/engine/chartModel/index.js'
import { createFrameCoordinates } from '@/engine/coordinates/impl/frameCoordinates.js'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { bindRenderAxis } from '@/foundation/geometry/axisBinding.js'
import type { Point } from '@/foundation/geometry/index.js'
import {
  type BoundRenderContext,
  type DrawingFrameProjection,
  type DrawingPrimitive,
  type DrawingStyle,
  POINT_ROLE,
  PRIMITIVE_KIND,
  type RenderContext,
  type SnapLine,
  type XAxisRange,
  type YAxisRange,
} from '@/foundation/plugin/index.js'
import { periodMs } from '@/foundation/time/period.js'
import { createScriptColorResolver, resolveThemeColors } from '@/foundation/tokens/index.js'
import { isIntradayPeriod } from '@/foundation/types/chartPeriod.js'
import type { ChartSeriesDatum, KLineData } from '@/foundation/types/price.js'
import type { DrawingSeriesReader } from '../../data/impl/DrawingSeriesReader.js'
import type { DrawingDataProjection } from '../../data/types.js'
import { resolveAnchorHandles, resolveLineMidHandles } from '../../handles/impl/layout.js'
import type { DrawingHandlePort } from '../../handles/types.js'
import { createSelectionMarqueePrimitives } from '../../interaction/impl/selectionMarquee.js'
import type { DrawingSelectionMarquee, DrawingSnapIndicator } from '../../interaction/types.js'
import { drawingKindAxisLabels } from '../../model/impl/drawingKindSpecs.js'
import type { DrawingStore } from '../../render/impl/DrawingStore.js'
import type { DrawingPaintScope, DrawingSource } from '../../render/types.js'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay.js'
import type { DrawingTypeRegistry } from '../../shape/registry.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingProjection } from '../../shape/types.js'
import type {
  DrawingGeometry,
  DrawingKind,
  DrawingObject,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../../types.js'
import { resolveDrawingRenderAxis } from './drawingAxis.js'
import { intersectsDrawingRange } from './drawingExtent.js'
import { lineLabelBaseline } from './labelLayout.js'
import { resolveDrawingColors } from './resolveDrawingColors.js'

type MutableDrawingFrameProjection = {
  primitives: DrawingPrimitive[]
  yAxisRanges: YAxisRange[]
  xAxisRanges: XAxisRange[]
  axisLabels: AxisLabel[]
  snapLines: SnapLine[]
}

/** 基于当前帧坐标服务解析锚点屏幕坐标，分时与 K 线共用同一映射。 */
function createToScreen(context: RenderContext): (anchor: ResolvedDrawingAnchor) => Point {
  return (anchor) => ({
    x: context.coordinates.logicalToX(anchor.index) ?? Number.NaN,
    // 垂直线没有价格轴，纵向坐标按不可用处理；绘制只消费 x。
    y:
      anchor.type === 'vertical'
        ? Number.NaN
        : (context.coordinates.priceToY(anchor.price) ?? Number.NaN),
  })
}

/** 基于当前帧坐标服务与共享 K 线快照构造单轴投影；形状不读取视口全局状态，也不自行过滤行情。 */
function createProjection(
  context: BoundRenderContext,
  seriesData: DrawingSeriesSnapshot,
  data?: DrawingDataProjection,
  selected = false,
  preview = false,
): DrawingProjection {
  return {
    seriesData,
    plotWidth: context.viewport.plotWidth,
    paneHeight: context.pane.height,
    measureText: (text, fontSize) => {
      const measure = (context as { measureContext?: CanvasRenderingContext2D }).measureContext
      if (!measure) return Math.max(12, text.length * fontSize * 0.6)
      measure.save()
      measure.font = `${fontSize}px sans-serif`
      const width = measure.measureText(text).width
      measure.restore()
      return width
    },
    scrollLeft: context.viewport.scrollLeft,
    isLogAxis: context.axis.isLogScale(),
    xOf: (index) => context.coordinates.logicalToX(index) ?? Number.NaN,
    yOf: (price) => context.coordinates.priceToY(price) ?? Number.NaN,
    ...(data === undefined ? {} : { data }),
    selected,
    preview,
  }
}

/** 帧级 K 线快照：整帧只构造一次，价格范围与全部绘图投影共享同一份数组。 */
export type DrawingSeriesSnapshot = readonly KLineData[]

/** 从当前帧原始序列构造 K 线快照；只有这里执行全量过滤，分时点与 close 非数字的条目按精确判定排除。 */
export function createDrawingSeriesSnapshot(
  data: ReadonlyArray<ChartSeriesDatum>,
): DrawingSeriesSnapshot {
  return data.filter(
    (item): item is KLineData => 'close' in item && typeof item.close === 'number',
  )
}

/** 缺失时间锚点对应的数据时不能生成几何，禁止复用旧位置。 */
function hasResolvableTimeAnchors(drawing: ResolvedDrawingObject): boolean {
  return drawing.anchors.every((anchor) => {
    // 垂直线没有价格轴：只要时间可解析就能生成几何。
    if (anchor.type !== 'vertical' && !Number.isFinite(anchor.price)) return false
    if (anchor.logicalIndex !== undefined) return Number.isFinite(anchor.index)
    const timestamp = typeof anchor.time === 'string' ? Date.parse(anchor.time) : anchor.time
    return timestamp === undefined || Number.isFinite(anchor.index)
  })
}

/** 解析时间锚点的时间戳；字符串日期与数字时间戳统一为数字。 */
function parseAnchorTime(time: DrawingObject['anchors'][number]['time']): number | undefined {
  return typeof time === 'string' ? Date.parse(time) : time
}

/** 将单个持久化锚点重新定位到当前数据序列。 */
function resolveAnchorForFrame(
  anchor: DrawingObject['anchors'][number],
  drawing: DrawingObject,
  context: RenderContext,
): ResolvedDrawingAnchor {
  if (anchor.logicalIndex !== undefined) return { ...anchor, index: anchor.logicalIndex }
  const timestamp = parseAnchorTime(anchor.time)
  return {
    ...anchor,
    index:
      timestamp === undefined
        ? Number.NaN
        : ((drawing.xloc === 'bar_time'
            ? context.coordinates.timeToLogical(timestamp)
            : context.coordinates.timeToSlot(timestamp)) ?? Number.NaN),
  }
}

/** 将持久化时间锚点重新定位到当前数据序列，避免历史数据 prepend 后沿用过期 index。 */
function resolveDrawingForFrame(
  drawing: DrawingObject,
  context: RenderContext,
): ResolvedDrawingObject {
  return {
    ...drawing,
    anchors: drawing.anchors.map((anchor) => resolveAnchorForFrame(anchor, drawing, context)),
  }
}

/** 手柄点：锚点圆点与线段平移方块，两者都只在选中态可见。 */
function isHandlePoint(primitive: DrawingPrimitive): boolean {
  return (
    primitive.kind === PRIMITIVE_KIND.point &&
    (primitive.role === POINT_ROLE.anchor || primitive.role === POINT_ROLE['translate-handle'])
  )
}

/** 锚点只在选中态可见：未选中的图元不画线段端点，也不投影任何手柄点。 */
function withoutAnchorVisuals(primitive: DrawingPrimitive): DrawingPrimitive | null {
  if (primitive.kind === PRIMITIVE_KIND.line) return { ...primitive, showEndpoints: false }
  if (isHandlePoint(primitive)) return null
  return primitive
}

/**
 * 选中态不重写 primitive 样式：形状可能自带逐元素颜色，选中反馈由手柄与轴标注承担。
 * 未选中态不投影锚点；创建中的预览例外，正在放置的点需要即时反馈。
 */
function resolveStyledPrimitives(
  primitives: ReadonlyArray<DrawingPrimitive>,
  drawing: ResolvedDrawingObject,
  isSelected: boolean,
): DrawingPrimitive[] {
  if (isSelected || drawing.id === PREVIEW_ID) return [...primitives]
  return primitives.map(withoutAnchorVisuals).filter((primitive) => primitive !== null)
}

/**
 * 选中图元的线段中点手柄：位置由手柄布局统一解析，这里只负责转成绘制原语。
 * 与锚点同色、同半径，形状由绘制侧决定。
 * @param drawing 已解析到当前帧的图元
 * @param port 帧投影端口（锚点投影 + 本帧 Pane 边界）
 */
function projectLineMidHandlePrimitives(
  drawing: ResolvedDrawingObject,
  port: DrawingHandlePort<ResolvedDrawingAnchor>,
): DrawingPrimitive[] {
  return resolveLineMidHandles(drawing, port).map(
    (handle): DrawingPrimitive => ({
      kind: PRIMITIVE_KIND.point,
      role: POINT_ROLE['translate-handle'],
      point: handle.point,
      style: { stroke: drawing.style.stroke },
    }),
  )
}

/** 锚点手柄：与命中共用 resolveAnchorHandles，选中/预览时统一绘制。 */
function projectAnchorHandlePrimitives(
  drawing: ResolvedDrawingObject,
  port: DrawingHandlePort<ResolvedDrawingAnchor>,
  customHandles: DrawingGeometry['handles'],
): DrawingPrimitive[] {
  const type = requireDrawingType(drawing.kind)
  const spec = type.anchorSpec()
  return resolveAnchorHandles(drawing, port, {
    selected: true,
    ...(customHandles === undefined ? {} : { handles: customHandles }),
    slots: spec.slots,
  }).map(
    (handle): DrawingPrimitive => ({
      kind: PRIMITIVE_KIND.point,
      role: handle.role === 'translate-handle' ? POINT_ROLE['translate-handle'] : POINT_ROLE.anchor,
      point: handle.point,
      style: { stroke: drawing.style.stroke },
    }),
  )
}

/** 将持久化文本附加到对应线段；锚点、旋转、对齐与基线由渲染器和热点共用同一约定。 */
function attachDrawingLabels(
  drawing: ResolvedDrawingObject,
  primitives: ReadonlyArray<DrawingPrimitive>,
): DrawingPrimitive[] {
  return primitives.map((primitive) => {
    if (!('labelTarget' in primitive) || !primitive.labelTarget) return primitive
    const label = drawing.labels?.[primitive.labelTarget]
    if (!label) return primitive
    return {
      ...primitive,
      text: {
        ...label,
        ...(primitive.kind === PRIMITIVE_KIND.area || primitive.kind === PRIMITIVE_KIND.polyline
          ? {}
          : { baseline: lineLabelBaseline(label.side) }),
      },
    }
  })
}

/** 锚点逻辑索引是否落在当前可见区间。 */
function isAnchorIndexVisible(
  anchor: ResolvedDrawingAnchor,
  range: RenderContext['range'],
): boolean {
  return Number.isFinite(anchor.index) && anchor.index >= range.start && anchor.index < range.end
}

/** 解析锚点用于时间轴标签的时间戳；索引锚点走连续投影，时间锚点直接使用保存的时间。 */
function resolveAnchorTimestamp(
  anchor: ResolvedDrawingAnchor,
  context: RenderContext,
): number | null {
  if (anchor.logicalIndex !== undefined) return context.coordinates.logicalToTime(anchor.index)
  const parsed = typeof anchor.time === 'string' ? Date.parse(anchor.time) : anchor.time
  return parsed !== undefined && Number.isFinite(parsed) ? parsed : null
}

/** 价格轴标签：以轴值域里的价格进入帧级收集，文本与精度由列投影决定。 */
function pushPriceAxisLabel(
  context: BoundRenderContext,
  price: number,
  color: string,
  output: MutableDrawingFrameProjection,
): void {
  output.axisLabels.push({
    kind: 'value',
    axisId: context.axisId,
    role: 'tag',
    value: price,
    background: color,
  })
}

/** 时间轴标签：以逻辑槽位进入帧级收集，像素由时间轴列投影换算。 */
function pushTimeAxisLabel(
  text: string,
  index: number,
  color: string,
  output: MutableDrawingFrameProjection,
): void {
  output.axisLabels.push({ kind: 'time', role: 'tag', index, text, background: color })
}

/** 价格标签与时间标签共用同一锚点可见性判断。 */
function resolveTimeLabelText(
  anchor: ResolvedDrawingAnchor,
  priceLabelOnly: boolean,
  indexVisible: boolean,
  context: RenderContext,
): string | null {
  if (priceLabelOnly || !indexVisible) return null
  const timestamp = resolveAnchorTimestamp(anchor, context)
  if (timestamp === null) return null
  // 日线以下补齐时分；日线及以上保留纯日期，与时间轴刻度的粒度一致。
  return isIntradayPeriod(context.period)
    ? context.displayTimeFormatter.formatDateTime(timestamp)
    : context.displayTimeFormatter.formatDate(timestamp)
}

/** 把一个锚点的价格与时间投影为轴标签；两轴各自独立判定。 */
function projectAnchorAxisLabels(
  anchor: ResolvedDrawingAnchor,
  priceLabelOnly: boolean,
  timeLabelOnly: boolean,
  color: string,
  context: BoundRenderContext,
  output: MutableDrawingFrameProjection,
): void {
  // 水平类图元横贯整个视口，价格轴标签不依赖锚点时间是否在可视范围内。
  const indexVisible = isAnchorIndexVisible(anchor, context.range)
  // 垂直线没有价格轴：只按时间轴注册标签，不能因为缺价格而整条跳过。
  const price = anchor.type === 'vertical' || !Number.isFinite(anchor.price) ? null : anchor.price
  if (!timeLabelOnly && price !== null && (priceLabelOnly || indexVisible))
    pushPriceAxisLabel(context, price, color, output)
  const timeText = resolveTimeLabelText(anchor, priceLabelOnly, indexVisible, context)
  if (timeText !== null) pushTimeAxisLabel(timeText, anchor.index, color, output)
}

/** 收集可见锚点，投影价格范围带与时间范围带。 */
function projectAxisRangeBands(
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
  color: string,
  context: BoundRenderContext,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
  output: MutableDrawingFrameProjection,
): void {
  const valid = anchors.filter(
    (anchor): anchor is ResolvedDrawingAnchor & { readonly price: number } =>
      anchor.type !== 'vertical' &&
      isAnchorIndexVisible(anchor, context.range) &&
      Number.isFinite(anchor.price),
  )
  if (valid.length < 2) return
  const prices = valid.map((anchor) => anchor.price)
  const indices = valid.map((anchor) => anchor.index)
  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)
  const coordinates = context.coordinates
  const topY = coordinates.priceToY(maxPrice)
  const bottomY = coordinates.priceToY(minPrice)
  if (minPrice !== maxPrice && topY !== null && bottomY !== null) {
    output.yAxisRanges.push({
      axisId: context.axisId,
      topY,
      bottomY,
      color,
      opacity: 0.15,
    })
  }
  const left =
    toScreen({ id: '', index: Math.min(...indices), price: minPrice }).x + context.scrollLeft
  const right =
    toScreen({ id: '', index: Math.max(...indices), price: maxPrice }).x + context.scrollLeft
  if (left !== right) output.xAxisRanges.push({ leftX: left, rightX: right, color, opacity: 0.15 })
}

/** 将一个选中图元的锚点投影为坐标轴标签和范围带。 */
function projectAxisDecorations(
  kind: DrawingKind,
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
  style: DrawingStyle,
  context: BoundRenderContext,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
  output: MutableDrawingFrameProjection,
): void {
  const axisLabels = drawingKindAxisLabels(kind)
  const priceLabelOnly = axisLabels === 'price'
  const timeLabelOnly = axisLabels === 'time'
  for (const anchor of anchors) {
    projectAnchorAxisLabels(anchor, priceLabelOnly, timeLabelOnly, style.stroke, context, output)
  }
  projectAxisRangeBands(anchors, style.stroke, context, toScreen, output)
}

/** 单帧投影的共享状态；把长参数表收敛成一份，避免辅助函数逐个透传。 */
interface FrameProjectionState {
  readonly definitions: DrawingTypeRegistry
  readonly context: BoundRenderContext
  /** 本帧共享 K 线快照；数据型图元读取与投影都使用这一份，不再读取 context.data。 */
  readonly seriesData: DrawingSeriesSnapshot
  readonly selectedIds: ReadonlySet<string>
  readonly toScreen: (anchor: ResolvedDrawingAnchor) => Point
  readonly handlePort: DrawingHandlePort<ResolvedDrawingAnchor>
  readonly themeColors: ReturnType<typeof resolveThemeColors>
  readonly handlePrimitives: DrawingPrimitive[]
  readonly output: MutableDrawingFrameProjection
  /** 数据型图元的按图元读取备忘；只有正式用户图元参与读取。 */
  readonly series?: DrawingSeriesReader
  readonly seriesRenderer?: PrimaryRendererType
}

/** 帧投影端口：锚点经本帧快照投影，边界取本帧 Pane 尺寸；单轴锚点保留单轴语义。 */
function createHandlePort(
  context: RenderContext,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
): DrawingHandlePort<ResolvedDrawingAnchor> {
  return {
    bounds: { plotWidth: context.viewport.plotWidth, paneHeight: context.pane.height },
    projectAnchor: (anchor) => {
      const point = toScreen(anchor)
      if (anchor.type === 'horizontal') return { type: 'horizontal', y: point.y }
      if (anchor.type === 'vertical') return { type: 'vertical', x: point.x }
      return { type: 'point', x: point.x, y: point.y }
    },
  }
}

/** 已提交层线段的磁吸候选；会话覆盖不进入候选，拖拽中的图元吸自己会形成反馈回路。 */
function collectSnapLines(
  state: FrameProjectionState,
  drawing: ResolvedDrawingObject,
  geometry: DrawingGeometry,
): void {
  for (const primitive of geometry.primitives) {
    if (primitive.kind !== PRIMITIVE_KIND.line) continue
    state.output.snapLines.push({
      drawingId: drawing.id,
      a: primitive.a,
      b: primitive.b,
      ...horizontalPrice(
        drawing,
        geometry.computedAnchors ?? [],
        state.toScreen,
        primitive.a,
        primitive.b,
      ),
    })
  }
}

/** 通过公共坐标服务解析锚点；时间每帧重新投影，不缓存跨帧的索引。 */
function resolveStoredDrawing(
  context: RenderContext,
  storedDrawing: DrawingObject,
): ResolvedDrawingObject {
  const frameDrawing = resolveDrawingForFrame(storedDrawing, context)
  // 图元颜色可能是脚本别名或主题 Token，投影成当前主题色值后再交给几何与渲染。
  const resolve = createScriptColorResolver(
    resolveThemeColors(context.theme, context.isAsiaMarket, context.colorPresetSettings),
  )
  const colors = resolveDrawingColors(
    frameDrawing.kind,
    frameDrawing.style,
    frameDrawing.params,
    resolve,
  )
  return { ...frameDrawing, style: colors.style, params: colors.params }
}

/** 绘制与轴范围共用的唯一图元入口：解析锚点、验证坐标并按定义裁剪。 */
function resolveVisibleDrawing(
  storedDrawing: DrawingObject,
  definitions: DrawingTypeRegistry,
  context: RenderContext,
): ResolvedDrawingObject | null {
  if (context.range.end <= context.range.start) return null
  // 标的作用域、工作区与周期可见性已由 DrawingStore 统一过滤；这里只判断时间范围与锚点可解析性。
  const drawing = resolveStoredDrawing(context, storedDrawing)
  if (!hasResolvableTimeAnchors(drawing)) return null
  return intersectsDrawingRange(definitions.extent(drawing), context.range) ? drawing : null
}

/**
 * 仅汇总公共可见性入口接受的图元，供各 Pane 自动价格范围使用。
 * @param drawings 当前轴分组下的可见图元
 * @param definitions 图元几何注册表
 * @param context 当前轴绑定后的帧上下文
 * @param seriesData 本帧共享 K 线快照，由调用方每帧构造一次
 * @returns 图元价格带极值，没有可用图元时返回 null
 */
export function computeDrawingPriceRange(
  drawings: readonly DrawingObject[],
  definitions: DrawingTypeRegistry,
  context: BoundRenderContext,
  seriesData: DrawingSeriesSnapshot,
): { min: number; max: number } | null {
  let min = Infinity
  let max = -Infinity
  for (const storedDrawing of drawings) {
    const drawing = resolveVisibleDrawing(storedDrawing, definitions, context)
    if (!drawing) continue
    // 形状可以声明实际参与自动范围的价格带（回归通道用拟合带而不是锚点价格）。
    const geometry = definitions.compute(drawing, createProjection(context, seriesData))
    if (geometry?.priceRange) {
      min = Math.min(min, geometry.priceRange.min)
      max = Math.max(max, geometry.priceRange.max)
      continue
    }
    for (const anchor of drawing.anchors) {
      // 垂直线没有价格轴，不参与图元价格范围。
      if (anchor.type === 'vertical') continue
      min = Math.min(min, anchor.price)
      max = Math.max(max, anchor.price)
    }
  }
  return Number.isFinite(min) && Number.isFinite(max) ? { min, max } : null
}

/** 投影单个图元；视口外或几何不可解析的图元直接跳过。 */
function projectStoredDrawing(
  state: FrameProjectionState,
  storedDrawing: DrawingObject,
  scope: DrawingPaintScope,
): void {
  const axisId = resolveDrawingRenderAxis(state.context.pane, storedDrawing)
  const bound = bindRenderAxis(state.context, axisId)
  const context = {
    ...bound,
    coordinates: createFrameCoordinates({
      data: bound.data,
      range: bound.range,
      kLineCenters: bound.kLineCenters,
      scrollLeft: bound.scrollLeft,
      dpr: bound.dpr,
      kWidth: bound.kWidth,
      kGap: bound.kGap,
      dataView: bound.dataView,
      priceAxis: bound.axis,
    }),
  }
  const toScreen = createToScreen(context)
  state = { ...state, context, toScreen, handlePort: createHandlePort(context, toScreen) }
  const { definitions } = state
  const drawing = resolveVisibleDrawing(storedDrawing, definitions, context)
  if (!drawing) return

  // 数据型图元只在正式用户图元这一遍读取窗口；预览与会话覆盖不发起取数。
  const chartBarMs = periodMs(context.period)
  let data: DrawingDataProjection | undefined
  if (scope === 'committed' && state.series !== undefined && state.seriesRenderer !== undefined) {
    const query = definitions.get(drawing.kind)?.dataQuery?.(drawing, {
      seriesData: state.seriesData,
      chartBarMs,
    })
    if (query) {
      data = {
        state: state.series.read(query),
        seriesRenderer: state.seriesRenderer,
      }
    }
  }
  const isSelected = isDrawingInteractive(drawing) && state.selectedIds.has(drawing.id)
  const geometry = definitions.compute(
    drawing,
    createProjection(context, state.seriesData, data, isSelected, drawing.id === PREVIEW_ID),
  )
  if (geometry) {
    if (scope === 'committed') collectSnapLines(state, drawing, geometry)
    const primitives = attachDrawingLabels(drawing, geometry.primitives)
    state.output.primitives.push(...resolveStyledPrimitives(primitives, drawing, isSelected))
  }
  // 锚点是交互状态，不依赖形状是否已经能产出完整几何；预览首点必须立即可见。
  const showHandles = isSelected || drawing.id === PREVIEW_ID
  if (showHandles) {
    state.handlePrimitives.push(
      ...projectAnchorHandlePrimitives(drawing, state.handlePort, geometry?.handles),
    )
    if (isSelected) {
      state.handlePrimitives.push(...projectLineMidHandlePrimitives(drawing, state.handlePort))
    }
  }
  if (!isSelected || !geometry) return
  projectAxisDecorations(
    drawing.kind,
    [...drawing.anchors, ...(geometry.computedAnchors ?? [])],
    drawing.style,
    context,
    state.toScreen,
    state.output,
  )
}

/**
 * 按 scope 投影当前 Pane 图元并收集轴标签；先按可见索引区间裁掉视口外图元。
 * @param store 可见图元来源
 * @param definitions 图元几何注册表
 * @param context 当前 Pane 的渲染上下文
 * @param seriesData 本帧共享 K 线快照，由调用方每帧构造一次并传给所有层
 */
export function projectDrawingsForFrame(
  store: DrawingStore,
  definitions: DrawingTypeRegistry,
  context: RenderContext,
  seriesData: DrawingSeriesSnapshot,
  selectionMarquee: DrawingSelectionMarquee | null = null,
  scope: DrawingPaintScope = 'all',
  snapIndicator: DrawingSnapIndicator | null = null,
  source: DrawingSource = 'all',
  /** 按图元收集原语；提供时正式图元移出聚合结果，只留下手柄、框选与磁吸。 */
  objects?: Map<string, ReadonlyArray<DrawingPrimitive>>,
  /** 数据型图元的读取器；命中与价格范围路径不提供。 */
  series?: DrawingSeriesReader,
  /** 主序列渲染类型；数据型图元据此镜像图表形态。 */
  seriesRenderer?: PrimaryRendererType,
): DrawingFrameProjection {
  const output: MutableDrawingFrameProjection = {
    primitives: [],
    yAxisRanges: [],
    xAxisRanges: [],
    axisLabels: [],
    snapLines: [],
  }
  const primaryAxisId = context.pane.primaryAxisId
  if (primaryAxisId === null)
    throw new KLineChartError(
      GENERIC_ERROR_CODES.INVALID_STATE,
      `Pane ${context.pane.id} 没有主轴，不能投影绘图`,
    )
  // 根上下文没有当前轴；投影入口显式绑定窗格主轴，单个图元再按自身轴重绑。
  // 入口绑定只用于主轴语义，不携带帧变换；每个图元绑定时再从自己的轴派生。
  const bound = { ...bindRenderAxis(context, primaryAxisId), dataTransform: undefined }
  const toScreen = createToScreen(bound)
  const themeColors = resolveThemeColors(bound.theme, bound.isAsiaMarket, bound.colorPresetSettings)
  const state: FrameProjectionState = {
    definitions,
    context: bound,
    seriesData,
    selectedIds: new Set(store.getSelectedIds()),
    toScreen,
    handlePort: createHandlePort(bound, toScreen),
    themeColors,
    // 手柄统一在所有图元之后压入，保证不被后画的图元遮住。
    handlePrimitives: [],
    output,
    ...(series === undefined ? {} : { series }),
    ...(seriesRenderer === undefined ? {} : { seriesRenderer }),
  }
  for (const storedDrawing of store.getVisibleByPane(
    {
      paneId: context.pane.id,
      workspaceId: resolveChartWorkspaceId(context.dataView),
      symbolKey: context.symbolKey,
      period: context.period,
    },
    scope,
    source,
  )) {
    if (objects === undefined) {
      projectStoredDrawing(state, storedDrawing, scope)
      continue
    }
    const start = output.primitives.length
    projectStoredDrawing(state, storedDrawing, scope)
    objects.set(storedDrawing.id, output.primitives.splice(start))
  }
  output.primitives.push(...state.handlePrimitives)
  if (selectionMarquee?.paneId === context.pane.id) {
    output.primitives.push(...createSelectionMarqueePrimitives(selectionMarquee, themeColors))
  }
  if (snapIndicator?.paneId === context.pane.id) {
    output.primitives.push(createSnapIndicatorPrimitive(snapIndicator, themeColors.selectionStroke))
  }
  return output
}

/**
 * 水平线段的精确价格：找出投影 Y 与该线段相同的锚点，直接取它的领域价格。
 *
 * 这样吸附到水平线时写回的是原值，而不是 `yToPrice(priceToY(price))` 的浮点回环。
 * 非水平线段没有单一价格，不产出该字段。
 */
function horizontalPrice(
  drawing: ResolvedDrawingObject,
  computedAnchors: ReadonlyArray<ResolvedDrawingAnchor>,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
  a: Point,
  b: Point,
): Partial<Pick<SnapLine, 'price'>> {
  if (Math.abs(a.y - b.y) > HORIZONTAL_EPSILON) return {}
  for (const anchor of [...drawing.anchors, ...computedAnchors]) {
    if (Math.abs(toScreen(anchor).y - a.y) > HORIZONTAL_EPSILON) continue
    return { price: anchor.price }
  }
  return {}
}

/** 判定「同一水平位置」的半像素容差。 */
const HORIZONTAL_EPSILON = 0.5

/**
 * 磁吸命中指示：命中点上的一枚空心圆点。
 *
 * 复用 point 原语的锚点形状（底色挖空 + 描边），颜色取交互标记 Token，
 * 因此明暗主题与配色预设自动跟随，不需要单独维护一套颜色。
 */
function createSnapIndicatorPrimitive(
  indicator: DrawingSnapIndicator,
  color: string,
): DrawingPrimitive {
  return {
    kind: PRIMITIVE_KIND.point,
    point: { x: indicator.x, y: indicator.y },
    style: { stroke: color },
  }
}
