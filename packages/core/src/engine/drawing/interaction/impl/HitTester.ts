/**
 * 通用命中：手柄、线段、轮廓、填充与文字都从形状的 ShapeGeometry 读取。
 *
 * 这里没有任何按 kind 的分支；图元种类之间的差异只在 DrawingType.geometry 中。
 */

import type { DrawingLabelPosition } from '@363045841yyt/klinechart-plot-contracts'
import type { DrawingViewportPort } from '@/controllers/types.js'
import {
  type Point,
  pointInCircle,
  pointInPolygon,
  pointToSegmentDistanceSq,
} from '@/foundation/geometry/index.js'
import { DEFAULT_DRAWING_FONT_SIZE } from '@/foundation/tokens/index.js'
import { anchorToScreen } from '../../geometry/impl/coordinateUtils.js'
import { formatDrawingTime } from '../../geometry/impl/drawingTimeText.js'
import {
  type TextBlockSize,
  estimateTextBlock,
  lineLabelBaseline,
  resolveAreaLabelLayout,
  resolveLineLabelLayout,
  textBlockHeight,
} from '../../geometry/impl/labelLayout.js'
import { resolveDrawingHandles } from '../../handles/impl/layout.js'
import type { DrawingHandle, DrawingHandlePort } from '../../handles/types.js'
import { drawingLabelTargets } from '../../model/impl/drawingLabels.js'
import { resolveDrawingColors } from '../../geometry/impl/resolveDrawingColors.js'
import { resolveFillHit, resolveShapeGeometry } from '../../shape/base.js'
import { extendLineToViewport } from '../../geometry/impl/lineClipping.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingProjection, ShapeGeometry, ShapeText } from '../../shape/types.js'
import type {
  DrawingLabel,
  DrawingLabelTarget,
  DrawingObject,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../../types.js'
import type { DrawingDragTarget, DrawingControlTarget, HitResult, LineLabelTarget } from '../types.js'

/** 二维线段，两端点为屏幕坐标（px）。 */
export interface LineSegment {
  a: Point
  b: Point
  labelTarget?: DrawingLabelTarget
}

/** 可拖拽点的点击命中半径（px）。 */
const DRAG_POINT_HIT_RADIUS = 8
/** 线段点击命中半径（px）。 */
const LINE_HIT_RADIUS = 6
const LINE_HIT_RADIUS_SQ = LINE_HIT_RADIUS * LINE_HIT_RADIUS
/** 文本热点半径（px）。 */
const LINE_LABEL_TARGET_RADIUS = 18
const LINE_LABEL_TARGET_RADIUS_SQ = LINE_LABEL_TARGET_RADIUS * LINE_LABEL_TARGET_RADIUS

let labelMeasureContext: CanvasRenderingContext2D | null | undefined

/** 命中侧的文字测量上下文；没有 DOM 时返回 null，空指针不缓存第二份状态。 */
function measureContext(): CanvasRenderingContext2D | null {
  if (labelMeasureContext === undefined) {
    labelMeasureContext =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  }
  return labelMeasureContext
}

/** 估算文字宽度：优先真实测量，无 canvas 时按字符宽度近似。 */
function labelTextWidth(text: string, fontSize: number): number {
  const context = measureContext()
  if (!context) return estimateTextBlock([text], fontSize).width
  context.font = `${fontSize}px sans-serif`
  return context.measureText(text).width
}

/**
 * 文字块尺寸：宽度优先 Canvas 实测，无 Canvas 时整块回退到共享估算；
 * 高度始终由共享行距给出，命中与绘制不会算出两个高度。
 */
function textBlockSize(lines: readonly string[], fontSize: number): TextBlockSize {
  const context = measureContext()
  if (!context) return estimateTextBlock(lines, fontSize)
  context.font = `${fontSize}px sans-serif`
  return {
    width: Math.max(...lines.map((line) => context.measureText(line).width)),
    height: textBlockHeight(lines.length, fontSize),
  }
}

/** 文本命中距离：锚点半径内恒命中，否则按实际文字块判断。 */
function labelHitDistanceSq(
  mouseX: number,
  mouseY: number,
  x: number,
  y: number,
  text: string | undefined,
  fontSize: number,
  align: CanvasTextAlign,
  baseline: 'bottom' | 'middle' | 'top',
  rotation = 0,
): number {
  const dx = mouseX - x
  const dy = mouseY - y
  const anchorDistanceSq = dx * dx + dy * dy
  if (!text || anchorDistanceSq <= LINE_LABEL_TARGET_RADIUS_SQ) return anchorDistanceSq

  const lines = text.split('\\n')
  const size = textBlockSize(lines, fontSize)
  const localX = dx * Math.cos(rotation) + dy * Math.sin(rotation)
  const localY = -dx * Math.sin(rotation) + dy * Math.cos(rotation)
  const left = labelLeftOffset(align, size.width)
  const top = baseline === 'bottom' ? -size.height : baseline === 'top' ? 0 : -size.height / 2
  return isInsideLabelBox(localX, localY, left, top, size.width, size.height) ? 0 : anchorDistanceSq
}

/** 按对齐方式把文本宽度换算为左边界偏移。 */
function labelLeftOffset(align: CanvasTextAlign, width: number): number {
  if (align === 'left') return 0
  return align === 'right' ? -width : -width / 2
}

/** 文本命中区按 5px 外扩，旋转后仍在局部坐标系比较。 */
function isInsideLabelBox(
  x: number,
  y: number,
  left: number,
  top: number,
  width: number,
  height: number,
): boolean {
  const padding = 5
  return (
    x >= left - padding &&
    x <= left + width + padding &&
    y >= top - padding &&
    y <= top + height + padding
  )
}

/** 形状命中所需的当前帧投影；与帧投影使用同一套单轴坐标规则。 */
function createProjection(
  drawing: DrawingObject,
  adapter: DrawingViewportPort,
  selected = false,
): DrawingProjection | null {
  const coordinates = adapter.getCoordinates(drawing.paneId)
  const viewport = adapter.getViewport()
  const pane = adapter.getPaneInfo(drawing.paneId)
  if (!coordinates || !viewport || !pane) return null
  return {
    seriesData: adapter.getData(),
    measureText: labelTextWidth,
    plotWidth: viewport.plotWidth,
    paneHeight: pane.height,
    scrollLeft: viewport.scrollLeft,
    isLogAxis: pane.isLogAxis,
    xOf: (index) => coordinates.logicalToX(index) ?? Number.NaN,
    yOf: (price) => coordinates.priceToY(price) ?? Number.NaN,
    // 命中重建的投影与帧投影共用同一 formatter，文字宽度才不会出现两套。
    formatTime: (timestamp) =>
      formatDrawingTime(adapter.getDisplayTimeFormatter(), adapter.getDrawingPeriod(), timestamp),
    selected,
  }
}

/** 把持久锚点解析成当前帧索引，并把样式/参数颜色解析成当前主题色值。 */
function resolveDrawing(
  drawing: DrawingObject,
  adapter: DrawingViewportPort,
): ResolvedDrawingObject | null {
  const coordinates = adapter.getCoordinates(drawing.paneId)
  if (!coordinates) return null
  const anchors: ResolvedDrawingAnchor[] = []
  for (const anchor of drawing.anchors) {
    if (anchor.type === 'horizontal') {
      anchors.push({ ...anchor, index: 0 })
      continue
    }
    const explicit = anchor.logicalIndex
    let index = explicit
    if (!Number.isFinite(index)) {
      const time = typeof anchor.time === 'string' ? Date.parse(anchor.time) : anchor.time
      const slot =
        time === undefined || !Number.isFinite(time) ? null : coordinates.timeToSlot(time)
      if (slot === null) return null
      index = slot
    }
    anchors.push({ ...anchor, index: index! })
  }
  // 几何允许对颜色做 alpha 合成，因此命中路径也必须先走颜色边界。
  const colors = resolveDrawingColors(
    drawing.kind,
    drawing.style,
    drawing.params,
    adapter.getDrawingColorResolver(),
  )
  return { ...drawing, anchors, style: colors.style, params: colors.params }
}

/** 当前帧的屏幕几何；供框选与拖拽复用。 */
function shapeGeometry(
  drawing: DrawingObject,
  adapter: DrawingViewportPort,
  selected = false,
): { projection: DrawingProjection; geometry: ShapeGeometry } | null {
  const projection = createProjection(drawing, adapter, selected)
  const resolved = resolveDrawing(drawing, adapter)
  if (!projection || !resolved) return null
  const geometry = resolveShapeGeometry(requireDrawingType(drawing.kind), resolved, projection)
  return geometry ? { projection, geometry } : null
}

/** Body hit-testing and marquee selection consume the same screen edges. */
function* geometryEdges(geometry: ShapeGeometry, plotWidth: number, paneHeight: number): Iterable<LineSegment> {
  const clip = { left: 0, top: 0, right: plotWidth, bottom: paneHeight }
  for (const segment of geometry.segments ?? []) {
    const edge = extendLineToViewport(segment, clip)
    if (edge) yield { ...edge, labelTarget: segment.labelTarget }
  }
  for (const { points, closed } of geometry.outlines ?? []) {
    const count = closed ? points.length : points.length - 1
    for (let index = 0; index < count; index++) {
      yield { a: points[index]!, b: points[(index + 1) % points.length]! }
    }
  }
}

/**
 * 参与命中的文字：selectionOnly 文字只在选中态可见。
 *
 * 未选中时它没有画出来，保留热区会抢走相邻图元的点击，因此命中侧统一跳过，
 * 选中态也不把它当标签目标，它只是编辑期读数。
 */
export function hitTestableTexts(geometry: ShapeGeometry): readonly ShapeText[] {
  return (geometry.texts ?? []).filter((text) => text.selectionOnly !== true)
}

/**
 * 几何的命中面：文字、线段与描边是本体；填充按图元类型声明的类别决定。
 * 填充是 background 时，指针落在填充内也只在没有本体命中时才返回 background。
 */
export function hitGeometry(
  geometry: ShapeGeometry,
  pointer: Point,
  drawing: DrawingObject,
  plotWidth: number,
  plotHeight: number,
  selected: boolean,
): 'body' | 'background' | null {
  const fontSize = drawing.style.fontSize ?? DEFAULT_DRAWING_FONT_SIZE
  const fill = resolveFillHit(requireDrawingType(drawing.kind).fillHit, selected)
  let areaHit = false
  for (const area of geometry.areas ?? []) {
    if (area.points.length >= 3 && pointInPolygon(pointer, area.points)) {
      areaHit = true
      break
    }
  }
  if (areaHit && fill === 'body') return 'body'
  for (const text of hitTestableTexts(geometry)) {
    const distance = labelHitDistanceSq(
      pointer.x,
      pointer.y,
      text.point.x,
      text.point.y,
      text.value,
      text.style?.fontSize ?? fontSize,
      text.align ?? 'left',
      text.baseline ?? 'bottom',
    )
    if (distance <= LINE_HIT_RADIUS_SQ) return 'body'
  }
  // 闭合轮廓只看描边，内部不是本体：填充由 areas 单独声明命中面。
  for (const { a, b } of geometryEdges(geometry, plotWidth, plotHeight)) {
    if (pointToSegmentDistanceSq(pointer.x, pointer.y, a, b) <= LINE_HIT_RADIUS_SQ) return 'body'
  }
  return areaHit ? 'background' : null
}

/** 无选中集合时手柄不参与命中。 */
const NO_SELECTION: ReadonlySet<string> = new Set()

/** 命中检测：手柄优先，其次形状本体。 */
export class HitTester {
  /** 返回指针下的图元与拖拽目标；本体全压背景填充，同类取最顶层。 */
  hitTest(
    mouseX: number,
    mouseY: number,
    drawings: DrawingObject[],
    adapter: DrawingViewportPort,
    selectedDrawingIds: ReadonlySet<string> = NO_SELECTION,
  ): HitResult | null {
    const pointer: Point = { x: mouseX, y: mouseY }
    const entries: {
      drawing: DrawingObject
      selected: boolean
      shape: ReturnType<typeof shapeGeometry>
    }[] = []
    for (const drawing of drawings) {
      const selected = selectedDrawingIds.has(drawing.id)
      entries.push({ drawing, selected, shape: shapeGeometry(drawing, adapter, selected) })
    }
    // 命中按绘制层级从上往下；数组是文档顺序，必须显式按 zIndex 排序。
    const ordered = [...entries].sort(
      (left, right) => (left.drawing.zIndex ?? 0) - (right.drawing.zIndex ?? 0),
    )
    // 手柄与几何无关：锚点未齐的图元也要能抓住锚点。
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      const { drawing, selected, shape } = ordered[index]!
      const spec = requireDrawingType(drawing.kind).anchorSpec()
      const handles = resolveDrawingHandles(drawing, this.createHandlePort(drawing, adapter), {
        selected,
        ...(shape?.geometry.handles === undefined ? {} : { handles: shape.geometry.handles }),
        slots: spec.slots,
      })
      for (const handle of handles) {
        if (pointInCircle(pointer, handle.point, DRAG_POINT_HIT_RADIUS)) {
          return {
            drawing,
            target: toDragTarget(handle),
            cursor: handle.cursor,
            isBackground: false,
          }
        }
      }
    }
    // 先找本体；没有本体才回落到背景填充，两者共用同一份几何结果。
    const surfaces: Array<'body' | 'background' | null> = new Array(ordered.length)
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      const { drawing, selected, shape } = ordered[index]!
      if (!shape) {
        surfaces[index] = null
        continue
      }
      const surface = hitGeometry(
        shape.geometry,
        pointer,
        drawing,
        shape.projection.plotWidth,
        shape.projection.paneHeight,
        selected,
      )
      surfaces[index] = surface
      if (surface === 'body') {
        return { drawing, target: { type: 'all' }, cursor: 'move', isBackground: false }
      }
    }
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      if (surfaces[index] !== 'background') continue
      return {
        drawing: ordered[index]!.drawing,
        target: { type: 'all' },
        cursor: 'default',
        isBackground: true,
      }
    }
    return null
  }

  /** 命中侧手柄端口：锚点投影 + Pane 边界。 */
  private createHandlePort(
    drawing: DrawingObject,
    adapter: DrawingViewportPort,
  ): DrawingHandlePort {
    const viewport = adapter.getViewport()
    const pane = adapter.getPaneInfo(drawing.paneId)
    return {
      bounds: viewport && pane ? { plotWidth: viewport.plotWidth, paneHeight: pane.height } : null,
      projectAnchor: (anchor) => anchorToScreen(anchor, drawing.paneId, adapter),
    }
  }

  /** 命中选中图元的可点控件；控件矩形来自形状几何，与绘制完全同源。 */
  findControl(
    mouseX: number,
    mouseY: number,
    drawings: ReadonlyArray<DrawingObject>,
    adapter: DrawingViewportPort,
    selectedDrawingIds: ReadonlySet<string>,
  ): DrawingControlTarget | null {
    for (const drawing of drawings) {
      if (!selectedDrawingIds.has(drawing.id) || drawing.locked === true) continue
      const shape = shapeGeometry(drawing, adapter, true)
      for (const control of shape?.geometry.controls ?? []) {
        const { rect } = control
        if (
          mouseX >= rect.x &&
          mouseX <= rect.x + rect.width &&
          mouseY >= rect.y &&
          mouseY <= rect.y + rect.height
        ) {
          return { drawingId: drawing.id, controlId: control.id, rect }
        }
      }
    }
    return null
  }

  /** 图元的屏幕线段；框选复用同一份几何。 */
  getDrawingLineSegments(drawing: DrawingObject, adapter: DrawingViewportPort): LineSegment[] {
    const shape = shapeGeometry(drawing, adapter)
    return shape ? [...geometryEdges(shape.geometry, shape.projection.plotWidth, shape.projection.paneHeight)] : []
  }

  /** 查找文本热点；线段标签优先于区域/文字块标签。 */
  findLabelTarget(
    mouseX: number,
    mouseY: number,
    drawings: ReadonlyArray<DrawingObject>,
    adapter: DrawingViewportPort,
  ): LineLabelTarget | null {
    let closestLine: LineLabelTarget | null = null
    let closestLineDistanceSq = LINE_LABEL_TARGET_RADIUS_SQ
    let bodyTarget: LineLabelTarget | null = null

    for (const drawing of drawings) {
      const targets = drawingLabelTargets(drawing.kind, drawing.params)
      if (targets.length === 0) continue
      const shape = shapeGeometry(drawing, adapter)
      if (!shape) continue
      const fontSize = drawing.style.fontSize ?? DEFAULT_DRAWING_FONT_SIZE

      for (const segment of shape.geometry.segments ?? []) {
        if (!segment.labelTarget) continue
        const label = drawing.labels?.[segment.labelTarget]
        const layout = resolveLineLabelLayout(segment.a, segment.b, label?.position, label?.side)
        const distanceSq = labelHitDistanceSq(
          mouseX,
          mouseY,
          layout.x,
          layout.y,
          label?.text,
          segment.style?.fontSize ?? fontSize,
          layout.align,
          lineLabelBaseline(label?.side),
          layout.rotation,
        )
        if (distanceSq > closestLineDistanceSq) continue
        closestLineDistanceSq = distanceSq
        closestLine = createLineLabelTarget(
          drawing,
          label,
          layout,
          segment.labelTarget,
          adapter,
          segment.style?.fontSize ?? fontSize,
        )
      }

      if (bodyTarget || !targets.includes('inside')) continue
      for (const text of hitTestableTexts(shape.geometry)) {
        const distanceSq = labelHitDistanceSq(
          mouseX,
          mouseY,
          text.point.x,
          text.point.y,
          text.value,
          text.style?.fontSize ?? fontSize,
          text.align ?? 'left',
          text.baseline ?? 'bottom',
        )
        if (distanceSq > LINE_LABEL_TARGET_RADIUS_SQ) continue
        bodyTarget = {
          drawingId: drawing.id,
          target: 'inside',
          x: text.point.x,
          y: text.point.y + (adapter.getPaneInfo(drawing.paneId)?.top ?? 0),
          rotation: 0,
          text: text.value,
          position: 'center',
          align: text.align ?? 'left',
          baseline: text.baseline ?? 'bottom',
          fontSize,
        }
        break
      }
      if (bodyTarget) continue
      const points =
        shape.geometry.areas?.[0]?.points ??
        shape.geometry.outlines?.[0]?.points ??
        (shape.geometry.segments ?? []).flatMap((segment) => [segment.a, segment.b])
      const geometry = readAreaLabelGeometry(drawing, points)
      if (!geometry) continue
      const text = drawing.labels?.inside?.text
      const distanceSq = labelHitDistanceSq(
        mouseX,
        mouseY,
        geometry.x,
        geometry.y,
        text,
        fontSize,
        geometry.align,
        'middle',
      )
      if (distanceSq > LINE_LABEL_TARGET_RADIUS_SQ) continue
      bodyTarget = {
        drawingId: drawing.id,
        target: 'inside',
        x: geometry.x,
        y: geometry.y + (adapter.getPaneInfo(drawing.paneId)?.top ?? 0),
        rotation: 0,
        text: text ?? '',
        position: geometry.position,
        align: geometry.align,
        baseline: 'middle',
        fontSize,
      }
    }

    return closestLine ?? bodyTarget
  }
}

/** 填充/文字热点的包围盒中心与对齐。 */
function readAreaLabelGeometry(
  drawing: DrawingObject,
  points: readonly Point[],
): { x: number; y: number; position: DrawingLabelPosition; align: CanvasTextAlign } | null {
  if (points.length === 0) return null
  const position = drawing.labels?.inside?.position ?? 'center'
  const layout = resolveAreaLabelLayout(
    Math.min(...points.map((point) => point.x)),
    Math.max(...points.map((point) => point.x)),
    position,
  )
  const y =
    (Math.min(...points.map((point) => point.y)) + Math.max(...points.map((point) => point.y))) / 2
  return { x: layout.x, y, position, align: layout.align }
}

/** 构造线段文本热点目标。 */
function createLineLabelTarget(
  drawing: DrawingObject,
  label: DrawingLabel | undefined,
  layout: ReturnType<typeof resolveLineLabelLayout>,
  target: DrawingLabelTarget,
  adapter: DrawingViewportPort,
  fontSize: number,
): LineLabelTarget {
  return {
    drawingId: drawing.id,
    target,
    x: layout.x,
    y: layout.y + (adapter.getPaneInfo(drawing.paneId)?.top ?? 0),
    rotation: layout.rotation,
    text: label?.text ?? '',
    position: label?.position ?? 'center',
    align: layout.align,
    baseline: lineLabelBaseline(label?.side),
    fontSize,
  }
}

/** 手柄命中转成拖拽目标。 */
function toDragTarget(handle: DrawingHandle): DrawingDragTarget {
  return handle.kind === 'anchor'
    ? { type: 'anchor', index: handle.anchorIndex }
    : { type: 'line-handle', lineIndex: handle.lineIndex }
}
