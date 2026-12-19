/** 将当前 Pane 的绘图一次性投影为图元和轴装饰数据。 */

import { isDrawingInteractive } from '@363045841yyt/klinechart-plot-contracts'
import type { AxisLabel } from '@/engine/axisLabels/index.js'
import { type PrimaryRendererType, resolveChartWorkspaceId } from '@/engine/chartModel/index.js'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { FrameCoordinates } from '@/foundation/geometry/frameCoordinates.js'
import type { Point } from '@/foundation/geometry/index.js'
import {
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
import { resolveThemeColors } from '@/foundation/tokens/index.js'
import type { DrawingSeriesReader } from '../../data/impl/DrawingSeriesReader.js'
import type { DrawingDataProjection } from '../../data/types.js'
import type { DrawingFrame, DrawingFrameAxis } from '../types.js'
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
import type {
  DrawingGeometry,
  DrawingKind,
  DrawingObject,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../../types.js'
import {
  createDrawingProjection,
  hasResolvableAnchors,
  renderContextDrawingFrame,
  resolvedAnchorTime,
  type DrawingSeriesSnapshot,
} from './drawingFrame.js'
import { intersectsDrawingRange } from './drawingExtent.js'
import { lineLabelBaseline } from './labelLayout.js'

type MutableDrawingFrameProjection = {
  primitives: DrawingPrimitive[]
  yAxisRanges: YAxisRange[]
  xAxisRanges: XAxisRange[]
  axisLabels: AxisLabel[]
  snapLines: SnapLine[]
}

/** 基于当前轴坐标服务解析锚点屏幕坐标，分时与 K 线共用同一映射。 */
function createToScreen(coordinates: FrameCoordinates): (anchor: ResolvedDrawingAnchor) => Point {
  return (anchor) => ({
    x: coordinates.logicalToX(anchor.index) ?? Number.NaN,
    // 垂直线没有价格轴，纵向坐标按不可用处理；绘制只消费 x。
    y:
      anchor.type === 'vertical'
        ? Number.NaN
        : (coordinates.priceToY(anchor.price) ?? Number.NaN),
  })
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
 * 坐标读数等选中态文字由形状按投影 selected/preview 直接产出，不在这里过滤。
 */
function resolveStyledPrimitives(
  primitives: ReadonlyArray<DrawingPrimitive>,
  drawing: ResolvedDrawingObject,
  isSelected: boolean,
): DrawingPrimitive[] {
  if (isSelected || drawing.id === PREVIEW_ID) return [...primitives]
  return primitives
    .map(withoutAnchorVisuals)
    .filter((primitive): primitive is DrawingPrimitive => primitive !== null)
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
  range: DrawingFrame['range'],
): boolean {
  return Number.isFinite(anchor.index) && anchor.index >= range.start && anchor.index < range.end
}

/** 价格轴标签：以轴值域里的价格进入帧级收集，文本与精度由列投影决定。 */
function pushPriceAxisLabel(
  axisId: string,
  price: number,
  color: string,
  output: MutableDrawingFrameProjection,
): void {
  output.axisLabels.push({
    kind: 'value',
    axisId,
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

/** 价格标签与时间标签共用同一锚点可见性判断；时间文本与画布坐标共用帧快照规则。 */
function resolveTimeLabelText(
  anchor: ResolvedDrawingAnchor,
  priceLabelOnly: boolean,
  indexVisible: boolean,
  frame: DrawingFrame,
): string | null {
  if (priceLabelOnly || !indexVisible) return null
  const timestamp = resolvedAnchorTime(anchor)
  if (timestamp === null) return null
  return frame.formatTime(timestamp)
}

/** 把一个锚点的价格与时间投影为轴标签；两轴各自独立判定。 */
function projectAnchorAxisLabels(
  anchor: ResolvedDrawingAnchor,
  priceLabelOnly: boolean,
  timeLabelOnly: boolean,
  color: string,
  frame: DrawingFrame,
  axis: DrawingFrameAxis,
  output: MutableDrawingFrameProjection,
): void {
  // 水平类图元横贯整个视口，价格轴标签不依赖锚点时间是否在可视范围内。
  const indexVisible = isAnchorIndexVisible(anchor, frame.range)
  // 垂直线没有价格轴：只按时间轴注册标签，不能因为缺价格而整条跳过。
  const price = anchor.type === 'vertical' || !Number.isFinite(anchor.price) ? null : anchor.price
  if (!timeLabelOnly && price !== null && (priceLabelOnly || indexVisible))
    pushPriceAxisLabel(axis.axisId, price, color, output)
  const timeText = resolveTimeLabelText(anchor, priceLabelOnly, indexVisible, frame)
  if (timeText !== null) pushTimeAxisLabel(timeText, anchor.index, color, output)
}

/** 收集可见锚点，投影价格范围带与时间范围带。 */
function projectAxisRangeBands(
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
  color: string,
  frame: DrawingFrame,
  axis: DrawingFrameAxis,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
  output: MutableDrawingFrameProjection,
): void {
  const valid = anchors.filter(
    (anchor): anchor is ResolvedDrawingAnchor & { readonly price: number } =>
      anchor.type !== 'vertical' &&
      isAnchorIndexVisible(anchor, frame.range) &&
      Number.isFinite(anchor.price),
  )
  if (valid.length < 2) return
  const prices = valid.map((anchor) => anchor.price)
  const indices = valid.map((anchor) => anchor.index)
  const minPrice = Math.min(...prices)
  const maxPrice = Math.max(...prices)
  const topY = axis.coordinates.priceToY(maxPrice)
  const bottomY = axis.coordinates.priceToY(minPrice)
  if (minPrice !== maxPrice && topY !== null && bottomY !== null) {
    output.yAxisRanges.push({
      axisId: axis.axisId,
      topY,
      bottomY,
      color,
      opacity: 0.15,
    })
  }
  const left =
    toScreen({ id: '', index: Math.min(...indices), price: minPrice }).x + frame.scrollLeft
  const right =
    toScreen({ id: '', index: Math.max(...indices), price: maxPrice }).x + frame.scrollLeft
  if (left !== right) output.xAxisRanges.push({ leftX: left, rightX: right, color, opacity: 0.15 })
}

/** 将一个选中图元的锚点投影为坐标轴标签和范围带。 */
function projectAxisDecorations(
  kind: DrawingKind,
  anchors: ReadonlyArray<ResolvedDrawingAnchor>,
  style: DrawingStyle,
  frame: DrawingFrame,
  axis: DrawingFrameAxis,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
  output: MutableDrawingFrameProjection,
): void {
  const axisLabels = drawingKindAxisLabels(kind)
  const priceLabelOnly = axisLabels === 'price'
  const timeLabelOnly = axisLabels === 'time'
  for (const anchor of anchors) {
    projectAnchorAxisLabels(
      anchor,
      priceLabelOnly,
      timeLabelOnly,
      style.stroke,
      frame,
      axis,
      output,
    )
  }
  projectAxisRangeBands(anchors, style.stroke, frame, axis, toScreen, output)
}

/** 单帧投影的共享状态；把长参数表收敛成一份，避免辅助函数逐个透传。 */
interface FrameProjectionState {
  readonly definitions: DrawingTypeRegistry
  readonly frame: DrawingFrame
  readonly selectedIds: ReadonlySet<string>
  readonly handlePrimitives: DrawingPrimitive[]
  readonly output: MutableDrawingFrameProjection
  /** 数据型图元的按图元读取备忘；只有正式用户图元参与读取。 */
  readonly series?: DrawingSeriesReader
  readonly seriesRenderer?: PrimaryRendererType
}

/** 帧投影手柄端口：锚点经本图元轴投影，边界取本帧 Pane 尺寸；单轴锚点保留单轴语义。 */
function createHandlePort(
  frame: DrawingFrame,
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
): DrawingHandlePort<ResolvedDrawingAnchor> {
  return {
    bounds: { plotWidth: frame.plotWidth, paneHeight: frame.paneHeight },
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
  toScreen: (anchor: ResolvedDrawingAnchor) => Point,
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
        toScreen,
        primitive.a,
        primitive.b,
      ),
    })
  }
}

/** 绘制与轴范围共用的唯一图元入口：解析锚点、验证坐标并按定义裁剪。 */
function resolveVisibleDrawing(
  storedDrawing: DrawingObject,
  definitions: DrawingTypeRegistry,
  frame: DrawingFrame,
): ResolvedDrawingObject | null {
  if (frame.range.end <= frame.range.start) return null
  // 标的作用域、工作区与周期可见性已由 DrawingStore 统一过滤；这里只判断时间范围与锚点可解析性。
  const drawing = frame.resolveDrawing(storedDrawing)
  if (!hasResolvableAnchors(drawing)) return null
  return intersectsDrawingRange(definitions.extent(drawing), frame.range) ? drawing : null
}

/** 仅汇总公共可见性入口接受的图元，供各 Pane 自动价格范围使用。 */
export function computeDrawingPriceRange(
  drawings: readonly DrawingObject[],
  definitions: DrawingTypeRegistry,
  context: RenderContext,
  seriesData: DrawingSeriesSnapshot,
): { min: number; max: number } | null {
  const frame = renderContextDrawingFrame(context, seriesData)
  let min = Infinity
  let max = -Infinity
  for (const storedDrawing of drawings) {
    const drawing = resolveVisibleDrawing(storedDrawing, definitions, frame)
    if (!drawing) continue
    // 形状可以声明实际参与自动范围的价格带（回归通道用拟合带而不是锚点价格）。
    const geometry = definitions.compute(
      drawing,
      createDrawingProjection(frame, frame.axisFor(drawing)),
    )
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
  const { definitions, frame } = state
  const drawing = resolveVisibleDrawing(storedDrawing, definitions, frame)
  if (!drawing) return
  const axis = frame.axisFor(drawing)
  const toScreen = createToScreen(axis.coordinates)
  const handlePort = createHandlePort(frame, toScreen)

  // 数据型图元只在正式用户图元这一遍读取窗口；预览与会话覆盖不发起取数。
  const chartBarMs = periodMs(frame.period)
  let data: DrawingDataProjection | undefined
  if (scope === 'committed' && state.series !== undefined && state.seriesRenderer !== undefined) {
    const query = definitions.get(drawing.kind)?.dataQuery?.(drawing, {
      seriesData: frame.seriesData,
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
    createDrawingProjection(frame, axis, {
      ...(data === undefined ? {} : { data }),
      selected: isSelected,
      preview: drawing.id === PREVIEW_ID,
    }),
  )
  if (geometry) {
    if (scope === 'committed') collectSnapLines(state, drawing, geometry, toScreen)
    const primitives = attachDrawingLabels(drawing, geometry.primitives)
    state.output.primitives.push(...resolveStyledPrimitives(primitives, drawing, isSelected))
  }
  // 锚点是交互状态，不依赖形状是否已经能产出完整几何；预览首点必须立即可见。
  const showHandles = isSelected || drawing.id === PREVIEW_ID
  if (showHandles) {
    state.handlePrimitives.push(
      ...projectAnchorHandlePrimitives(drawing, handlePort, geometry?.handles),
    )
    if (isSelected) {
      state.handlePrimitives.push(...projectLineMidHandlePrimitives(drawing, handlePort))
    }
  }
  if (!isSelected || !geometry) return
  projectAxisDecorations(
    drawing.kind,
    [...drawing.anchors, ...(geometry.computedAnchors ?? [])],
    drawing.style,
    frame,
    axis,
    toScreen,
    state.output,
  )
}

/** 按 scope 投影当前 Pane 图元并收集轴标签；先按可见索引区间裁掉视口外图元。 */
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
  const frame = renderContextDrawingFrame(context, seriesData)
  const themeColors = resolveThemeColors(context.theme, context.isAsiaMarket, context.colorPresetSettings)
  const state: FrameProjectionState = {
    definitions,
    frame,
    selectedIds: new Set(store.getSelectedIds()),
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
