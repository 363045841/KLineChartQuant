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
import { anchorToScreen, isScreenPoint } from '../../geometry/impl/coordinateUtils.js'
import { priceSpaceOf } from '../../geometry/impl/priceSpace.js'
import {
  LINE_LABEL_BASELINE,
  resolveAreaLabelLayout,
  resolveLineLabelLayout,
} from '../../geometry/impl/labelLayout.js'
import { resolveDrawingHandles } from '../../handles/impl/layout.js'
import type { DrawingHandle, DrawingHandlePort } from '../../handles/types.js'
import { drawingLabelTargets } from '../../model/impl/drawingLabels.js'
import { resolveShapeGeometry } from '../../shape/base.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingProjection, ShapeGeometry, ShapeSegment } from '../../shape/types.js'
import type {
  DrawingLabel,
  DrawingLabelTarget,
  DrawingObject,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../../types.js'
import type { DrawingDragTarget, HitResult, LineLabelTarget } from '../types.js'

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

/** 估算文字宽度：优先真实测量，无 canvas 时按字符宽度近似。 */
function labelTextWidth(text: string, fontSize: number): number {
  if (labelMeasureContext === undefined) {
    labelMeasureContext =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  }
  if (labelMeasureContext) {
    labelMeasureContext.font = `${fontSize}px sans-serif`
    return labelMeasureContext.measureText(text).width
  }
  return [...text].reduce((sum, char) => sum + fontSize * (char.charCodeAt(0) > 255 ? 1 : 0.65), 0)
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
  baseline: 'bottom' | 'middle',
  rotation = 0,
): number {
  const dx = mouseX - x
  const dy = mouseY - y
  const anchorDistanceSq = dx * dx + dy * dy
  if (!text || anchorDistanceSq <= LINE_LABEL_TARGET_RADIUS_SQ) return anchorDistanceSq

  const lines = text.split('\\n')
  const width = Math.max(...lines.map((line) => labelTextWidth(line, fontSize)))
  const height = lines.length * fontSize * 1.2
  const localX = dx * Math.cos(rotation) + dy * Math.sin(rotation)
  const localY = -dx * Math.sin(rotation) + dy * Math.cos(rotation)
  const left = labelLeftOffset(align, width)
  const top = baseline === 'bottom' ? -height : -height / 2
  return isInsideLabelBox(localX, localY, left, top, width, height) ? 0 : anchorDistanceSq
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
): DrawingProjection | null {
  const coordinates = adapter.getCoordinates(drawing.paneId)
  const viewport = adapter.getViewport()
  const pane = adapter.getPaneInfo(drawing.paneId)
  if (!coordinates || !viewport || !pane) return null
  return {
    seriesData: adapter.getData(),
    plotWidth: viewport.plotWidth,
    paneHeight: pane.height,
    scrollLeft: viewport.scrollLeft,
    space: priceSpaceOf(pane.scaleType),
    xOf: (index) => coordinates.logicalToX(index) ?? Number.NaN,
    yOf: (price) => coordinates.priceToY(price) ?? Number.NaN,
  }
}

/** 把持久锚点解析成当前帧索引；无法解析时返回 null。 */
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
  return { ...drawing, anchors }
}

/** 当前帧的屏幕几何；供框选与拖拽复用。 */
function shapeGeometry(
  drawing: DrawingObject,
  adapter: DrawingViewportPort,
): { projection: DrawingProjection; geometry: ShapeGeometry } | null {
  const projection = createProjection(drawing, adapter)
  const resolved = resolveDrawing(drawing, adapter)
  if (!projection || !resolved) return null
  const geometry = resolveShapeGeometry(requireDrawingType(drawing.kind), resolved, projection)
  return geometry ? { projection, geometry } : null
}

/** 按 extend 延长线段到足够远，命中与框选使用同一结果。 */
function extendSegment(
  segment: ShapeSegment,
  drawing: DrawingObject,
  plotWidth: number,
  plotHeight: number,
): LineSegment {
  const extend = segment.extend ?? drawing.extend ?? 'none'
  const maxLen = Math.max(plotWidth, plotHeight) * 4
  const dx = segment.b.x - segment.a.x
  const dy = segment.b.y - segment.a.y
  const start =
    extend === 'left' || extend === 'both'
      ? { x: segment.a.x - dx * maxLen, y: segment.a.y - dy * maxLen }
      : segment.a
  const end =
    extend === 'right' || extend === 'both'
      ? { x: segment.b.x + dx * maxLen, y: segment.b.y + dy * maxLen }
      : segment.b
  return {
    a: start,
    b: end,
    ...(segment.labelTarget === undefined ? {} : { labelTarget: segment.labelTarget }),
  }
}

/** 几何是否被指针命中：文字块、线段、填充与轮廓按顺序判断。 */
function hitGeometry(
  geometry: ShapeGeometry,
  pointer: Point,
  drawing: DrawingObject,
  plotWidth: number,
  plotHeight: number,
): boolean {
  const fontSize = drawing.style.fontSize ?? 12
  for (const text of geometry.texts ?? []) {
    const distance = labelHitDistanceSq(
      pointer.x,
      pointer.y,
      text.point.x,
      text.point.y,
      text.value,
      fontSize,
      text.align ?? 'left',
      text.baseline === 'top' ? 'bottom' : (text.baseline ?? 'bottom'),
    )
    if (distance <= LINE_HIT_RADIUS_SQ) return true
  }
  for (const segment of geometry.segments ?? []) {
    const extended = extendSegment(segment, drawing, plotWidth, plotHeight)
    if (
      pointToSegmentDistanceSq(pointer.x, pointer.y, extended.a, extended.b) <= LINE_HIT_RADIUS_SQ
    ) {
      return true
    }
  }
  for (const area of geometry.areas ?? []) {
    if (area.points.length >= 3 && pointInPolygon(pointer, area.points)) return true
  }
  for (const outline of geometry.outlines ?? []) {
    const points = outline.points
    if (outline.closed && points.length >= 3 && pointInPolygon(pointer, points)) return true
    const edgeCount = outline.closed ? points.length : points.length - 1
    for (let index = 0; index < edgeCount; index += 1) {
      const a = points[index]!
      const b = points[(index + 1) % points.length]!
      if (pointToSegmentDistanceSq(pointer.x, pointer.y, a, b) <= LINE_HIT_RADIUS_SQ) return true
    }
  }
  for (const arrow of geometry.arrows ?? []) {
    if (
      pointToSegmentDistanceSq(pointer.x, pointer.y, arrow.start, arrow.end) <= LINE_HIT_RADIUS_SQ
    )
      return true
  }
  return false
}

/** 无选中集合时手柄不参与命中。 */
const NO_SELECTION: ReadonlySet<string> = new Set()

/** 命中检测：手柄优先，其次形状本体。 */
export class HitTester {
  /** 返回指针下的图元与拖拽目标。 */
  hitTest(
    mouseX: number,
    mouseY: number,
    drawings: DrawingObject[],
    adapter: DrawingViewportPort,
    selectedDrawingIds: ReadonlySet<string> = NO_SELECTION,
  ): HitResult | null {
    const pointer: Point = { x: mouseX, y: mouseY }
    return (
      this.hitTestHandles(drawings, pointer, adapter, selectedDrawingIds) ??
      this.hitTestBodies(drawings, pointer, adapter)
    )
  }

  /** 锚点与线中点手柄优先参与命中。 */
  private hitTestHandles(
    drawings: readonly DrawingObject[],
    pointer: Point,
    adapter: DrawingViewportPort,
    selectedDrawingIds: ReadonlySet<string>,
  ): HitResult | null {
    for (const drawing of drawings) {
      const shape = shapeGeometry(drawing, adapter)
      const spec = requireDrawingType(drawing.kind).anchorSpec()
      const handles = resolveDrawingHandles(drawing, this.createHandlePort(drawing, adapter), {
        selected: selectedDrawingIds.has(drawing.id),
        ...(shape?.geometry.handles === undefined ? {} : { handles: shape.geometry.handles }),
        slots: spec.slots,
      })
      for (const handle of handles) {
        if (pointInCircle(pointer, handle.point, DRAG_POINT_HIT_RADIUS)) {
          return { drawing, target: toDragTarget(handle), cursor: handle.cursor }
        }
      }
    }
    return null
  }

  /** 形状本体：线段、填充、轮廓与文字。 */
  private hitTestBodies(
    drawings: readonly DrawingObject[],
    pointer: Point,
    adapter: DrawingViewportPort,
  ): HitResult | null {
    const viewport = adapter.getViewport()
    if (!viewport) return null
    for (const drawing of drawings) {
      const shape = shapeGeometry(drawing, adapter)
      if (!shape) continue
      if (hitGeometry(shape.geometry, pointer, drawing, viewport.plotWidth, viewport.plotHeight)) {
        return { drawing, target: { type: 'all' }, cursor: 'move' }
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

  /** 图元的屏幕线段；框选复用同一份几何。 */
  getDrawingLineSegments(drawing: DrawingObject, adapter: DrawingViewportPort): LineSegment[] {
    const viewport = adapter.getViewport()
    const shape = shapeGeometry(drawing, adapter)
    if (!viewport || !shape) return []
    const segments = (shape.geometry.segments ?? []).map((segment) =>
      extendSegment(segment, drawing, viewport.plotWidth, viewport.plotHeight),
    )
    // 轮廓类图元没有线段，框选按其轮廓边判断相交。
    for (const outline of shape.geometry.outlines ?? []) {
      const points = outline.points
      const edgeCount = outline.closed ? points.length : points.length - 1
      for (let index = 0; index < edgeCount; index += 1) {
        segments.push({ a: points[index]!, b: points[(index + 1) % points.length]! })
      }
    }
    return segments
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
      const fontSize = drawing.style.fontSize ?? 12

      for (const segment of shape.geometry.segments ?? []) {
        if (!segment.labelTarget) continue
        const label = drawing.labels?.[segment.labelTarget]
        const layout = resolveLineLabelLayout(segment.a, segment.b, label?.position)
        const distanceSq = labelHitDistanceSq(
          mouseX,
          mouseY,
          layout.x,
          layout.y,
          label?.text,
          fontSize,
          layout.align,
          'bottom',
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
          fontSize,
        )
      }

      if (bodyTarget || !targets.includes('inside')) continue
      for (const text of shape.geometry.texts ?? []) {
        const distanceSq = labelHitDistanceSq(
          mouseX,
          mouseY,
          text.point.x,
          text.point.y,
          text.value,
          fontSize,
          text.align ?? 'left',
          text.baseline === 'top' ? 'bottom' : (text.baseline ?? 'bottom'),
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
        shape.geometry.areas?.find((area) => area.role === 'fill')?.points ??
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
    baseline: LINE_LABEL_BASELINE,
    fontSize,
  }
}

/** 手柄命中转成拖拽目标。 */
function toDragTarget(handle: DrawingHandle): DrawingDragTarget {
  return handle.kind === 'anchor'
    ? { type: 'anchor', index: handle.anchorIndex }
    : { type: 'line-handle', lineIndex: handle.lineIndex }
}
