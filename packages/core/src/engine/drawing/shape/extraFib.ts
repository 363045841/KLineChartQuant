/**
 * 其余 Fibonacci 工具：按 Vela 的 FibRatios / RadialFib 模型重写。
 *
 * 每个工具只声明默认档位、锚点语义与几何；档位 codec、样式、设置和标签身份共用。
 */

import type { Point } from '@/foundation/geometry/index.js'
import { DRAWING_LEVEL_COLORS } from '@/foundation/tokens/index.js'
import { anchorExtent, UNBOUNDED_DRAWING_EXTENT } from '../geometry/impl/drawingExtent.js'
import { fibLadder } from './fib.js'
import type { ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  pointAnchorSpec,
  pointAnchors,
  projectPoints,
} from './base.js'
import { createLevelListCodec, parseDrawingLevel, withLevelParams, type DrawingLevel } from './levels.js'
import { defineParams } from './params.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import { arcPoints, distance, extendRay, spiralPoints } from './geometryHelpers.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  StyleSpec,
  TypedParamsCodec,
} from './types.js'

/** 保留扇形、环形和时间档位采用的颜色。 */
const CONSTRUCTION_COLORS = {
  1.382: DRAWING_LEVEL_COLORS.blue,
  2: DRAWING_LEVEL_COLORS.red,
  2.382: DRAWING_LEVEL_COLORS.red,
  2.618: DRAWING_LEVEL_COLORS.purple,
  3: DRAWING_LEVEL_COLORS.purple,
  5: DRAWING_LEVEL_COLORS.purple,
  8: DRAWING_LEVEL_COLORS.purple,
  13: DRAWING_LEVEL_COLORS.purple,
  21: DRAWING_LEVEL_COLORS.purple,
  34: DRAWING_LEVEL_COLORS.purple,
}

/** 通用档位工具：样式、档位字段、延伸字段与标签身份只声明一次。 */
abstract class LevelFibShape extends BaseDrawingType {
  readonly group = 'fibonacci'
  protected readonly ratioLabels: boolean = true
  private codec: TypedParamsCodec<Record<string, unknown>> | null = null

  protected abstract readonly ratios: readonly number[]
  protected get enabledRatios(): readonly number[] {
    return this.ratios
  }

  protected override paramsCodec(): TypedParamsCodec<Record<string, unknown>> {
    if (this.codec) return this.codec
    const ladder = createLevelListCodec({ kind: this.kind, defaults: fibLadder(this.ratios, this.enabledRatios, CONSTRUCTION_COLORS), parseLevel: parseDrawingLevel, layout: 'cells' })
    const display = defineParams(this.kind, {
      showRatios: { kind: 'boolean', label: '显示比例', defaultValue: true, group: '档位显示', tab: DRAWING_SETTING_TAB.text },
    })
    this.codec = this.ratioLabels ? withLevelParams(ladder, display) : ladder
    return this.codec
  }

  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ strokeColor: false, textColor: false, text: this.ratioLabels })
  }

  protected points(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
    count: number,
  ): Point[] | null {
    const anchors = pointAnchors(drawing, count)
    if (!anchors) return null
    const projected = projectPoints(projection, anchors)
    return projected && projected.length === count ? (projected as Point[]) : null
  }

  protected enabled(drawing: ResolvedDrawingObject) {
    return (drawing.params.levels as DrawingLevel[]).filter((entry) => entry.enabled)
  }

  protected segments(drawing: ResolvedDrawingObject, segments: ShapeSegment[], texts: ShapeText[]): ShapeGeometry {
    return { segments, ...(drawing.params.showRatios === false ? {} : { texts }) }
  }

  protected timeGrid(drawing: ResolvedDrawingObject, projection: DrawingProjection, origin: number, unit: number): ShapeGeometry | null {
    if (Math.abs(unit) < 1e-9) return null
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const entry of this.enabled(drawing)) {
      const x = projection.xOf(origin + entry.ratio * unit)
      if (!Number.isFinite(x)) continue
      segments.push({ a: { x, y: 0 }, b: { x, y: projection.paneHeight }, style: { stroke: entry.color } })
      texts.push({ value: String(entry.ratio), point: { x, y: 9 }, align: 'center', baseline: 'top', style: { textColor: entry.color } })
    }
    return this.segments(drawing, segments, texts)
  }
}

/** 斐波那契扇：从第一锚点穿过第二锚点时间处的各档位价格，再延伸到边缘。 */
class FibFanType extends LevelFibShape {
  readonly kind = 'fib-fan' as const
  readonly label = '斐波那契扇'
  protected readonly ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const

  override extent(drawing: ResolvedDrawingObject) {
    return fanExtent(drawing)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = this.points(drawing, projection, 2)
    const anchors = pointAnchors(drawing, 2)
    if (!points || !anchors) return null
    const [first, second] = points as [Point, Point]
    const [firstAnchor, secondAnchor] = anchors
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    const dir = second.x >= first.x ? 'right' : 'left'
    for (const entry of this.enabled(drawing)) {
      const fanY = projection.yOf(
        firstAnchor.price + entry.ratio * (secondAnchor.price - firstAnchor.price),
      )
      if (!Number.isFinite(fanY)) continue
      const ray = extendRay(first, { x: second.x, y: fanY }, dir, projection.plotWidth, projection.paneHeight)
      segments.push({ ...ray, style: { stroke: entry.color } })
      texts.push({
        value: String(entry.ratio),
        point: { x: dir === 'right' ? second.x + 5 : second.x - 5, y: fanY },
        align: dir === 'right' ? 'left' : 'right',
        baseline: 'bottom',
        style: { textColor: entry.color },
      })
    }
    return this.segments(drawing, segments, texts)
  }
}

/** 斐波那契时间区：按斐波那契数列倍数画纵向时间线。 */
class FibTimeZonesType extends LevelFibShape {
  readonly kind = 'fib-time-zones' as const
  readonly label = '斐波那契时间区'
  protected readonly ratios = [0, 1, 2, 3, 5, 8, 13, 21, 34] as const

  override extent() { return UNBOUNDED_DRAWING_EXTENT }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 2)
    if (!anchors) return null
    return this.timeGrid(drawing, projection, anchors[0].index, anchors[1].index - anchors[0].index)
  }
}

/** 斐波那契通道：基线 + 以第三锚点为偏移向量的平行线。 */
class FibChannelType extends LevelFibShape {
  readonly kind = 'fib-channel' as const
  readonly label = '斐波那契通道'
  protected readonly ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618] as const
  override readonly extendEditable = true

  override extent() { return UNBOUNDED_DRAWING_EXTENT }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = this.points(drawing, projection, 3)
    if (!points) return null
    const [a, b, c] = points as [Point, Point, Point]
    const dx = c.x - a.x
    const dy = c.y - a.y
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const entry of this.enabled(drawing)) {
      const ox = entry.ratio * dx
      const oy = entry.ratio * dy
      segments.push({
        a: { x: a.x + ox, y: a.y + oy },
        b: { x: b.x + ox, y: b.y + oy },
        extend: drawing.extend,
        style: { stroke: entry.color },
      })
      texts.push({
        value: String(entry.ratio),
        point: { x: b.x + ox + 5, y: b.y + oy },
        align: 'left',
        baseline: 'bottom',
        style: { textColor: entry.color },
      })
    }
    return this.segments(drawing, segments, texts)
  }
}

/** 斐波那契速度阻力扇：每个档位同时切分价格边与时间边。 */
class FibSpeedFanType extends LevelFibShape {
  readonly kind = 'fib-speed-fan' as const
  readonly label = '斐波那契速度阻力扇'
  protected readonly ratios = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const

  override extent(drawing: ResolvedDrawingObject) {
    return fanExtent(drawing)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = this.points(drawing, projection, 2)
    if (!points) return null
    const [pivot, far] = points as [Point, Point]
    const dx = far.x - pivot.x
    const dy = far.y - pivot.y
    const dir = dx >= 0 ? 'right' : 'left'
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const entry of this.enabled(drawing)) {
      const priceTarget = { x: pivot.x + dx, y: pivot.y + dy * entry.ratio }
      segments.push({
        ...extendRay(pivot, priceTarget, dir, projection.plotWidth, projection.paneHeight),
        style: { stroke: entry.color },
      })
      texts.push({
        value: String(entry.ratio),
        point: { x: dir === 'right' ? priceTarget.x + 5 : priceTarget.x - 5, y: priceTarget.y },
        align: dir === 'right' ? 'left' : 'right',
        baseline: 'bottom',
        style: { textColor: entry.color },
      })
      if (entry.ratio === 1) continue
      const timeTarget = { x: pivot.x + dx * entry.ratio, y: pivot.y + dy }
      segments.push({
        ...extendRay(pivot, timeTarget, dir, projection.plotWidth, projection.paneHeight),
        style: { stroke: entry.color },
      })
      texts.push({
        value: String(entry.ratio),
        point: { x: timeTarget.x, y: timeTarget.y + (dy >= 0 ? 12 : -12) },
        align: 'center',
        baseline: 'top',
        style: { textColor: entry.color },
      })
    }
    return this.segments(drawing, segments, texts)
  }
}

/** 趋势斐波那契时间：AB 时间幅度从 C 起投影。 */
class TrendFibTimeType extends LevelFibShape {
  readonly kind = 'trend-fib-time' as const
  readonly label = '趋势斐波那契时间'
  protected readonly ratios = [0, 0.382, 0.5, 0.618, 1, 1.382, 1.618, 2, 2.382, 2.618, 3] as const
  protected override get enabledRatios(): readonly number[] {
    return [0, 0.382, 0.618, 1, 1.382, 1.618, 2, 2.382, 2.618, 3]
  }

  override extent() { return UNBOUNDED_DRAWING_EXTENT }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 3)
    if (!anchors) return null
    return this.timeGrid(drawing, projection, anchors[2].index, anchors[1].index - anchors[0].index)
  }
}

/** 同心圆族：中心锚点 + 边锚点决定基准半径。 */
abstract class RadialFibShape extends LevelFibShape {
  protected override readonly ratioLabels = false
  override extent() { return UNBOUNDED_DRAWING_EXTENT }
  /** 圆弧扫掠；全圆为 0..2π。 */
  protected abstract sweep(center: Point, edge: Point): { a0: number; a1: number }
  /** 是否画基线。 */
  protected baseline(): boolean {
    return false
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = this.points(drawing, projection, 2)
    if (!points) return null
    const [center, edge] = points as [Point, Point]
    const radius = distance(center, edge)
    if (radius < 1) return null
    const { a0, a1 } = this.sweep(center, edge)
    const outlines = this.enabled(drawing).map((entry) => ({
      points: arcPoints(center.x, center.y, radius, a0, a1, entry.ratio),
      closed: a1 - a0 >= Math.PI * 2 - 1e-3,
      style: { stroke: entry.color },
    }))
    return {
      outlines,
      ...(this.baseline() ? { segments: [{ a: center, b: edge }] } : {}),
    }
  }
}

class FibCirclesType extends RadialFibShape {
  readonly kind = 'fib-circles' as const
  readonly label = '斐波那契圆'
  protected readonly ratios = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618] as const
  protected sweep() {
    return { a0: 0, a1: Math.PI * 2 }
  }
}

class FibArcsType extends RadialFibShape {
  readonly kind = 'fib-arcs' as const
  readonly label = '斐波那契弧'
  protected readonly ratios = [0.236, 0.382, 0.5, 0.618, 0.786, 1, 1.618, 2.618] as const

  protected override sweep(center: Point, edge: Point) {
    const phi = Math.atan2(edge.y - center.y, edge.x - center.x)
    return { a0: phi - Math.PI / 2, a1: phi + Math.PI / 2 }
  }

  protected override baseline() {
    return true
  }
}

/** 斐波那契楔形：顶点、半径锚点与角度锚点。 */
class FibWedgeType extends LevelFibShape {
  protected override readonly ratioLabels = false
  override extent() { return UNBOUNDED_DRAWING_EXTENT }
  readonly kind = 'fib-wedge' as const
  readonly label = '斐波那契楔形'
  protected readonly ratios = [0.236, 0.382, 0.5, 0.618, 0.786, 1] as const

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = this.points(drawing, projection, 3)
    if (!points) return null
    const [apex, radiusPoint, anglePoint] = points as [Point, Point, Point]
    const radius = distance(apex, radiusPoint)
    if (radius < 1) return null
    const angle1 = Math.atan2(radiusPoint.y - apex.y, radiusPoint.x - apex.x)
    const angle2 = Math.atan2(anglePoint.y - apex.y, anglePoint.x - apex.x)
    let lo = Math.min(angle1, angle2)
    let hi = Math.max(angle1, angle2)
    if (hi - lo > Math.PI) [lo, hi] = [hi, lo + Math.PI * 2]
    const outlines = this.enabled(drawing).map((entry) => ({
      points: arcPoints(apex.x, apex.y, radius, lo, hi, entry.ratio),
      closed: false,
      style: { stroke: entry.color },
    }))
    const secondLength = distance(apex, anglePoint)
    const secondRay =
      secondLength > 1e-6
        ? {
            x: apex.x + ((anglePoint.x - apex.x) / secondLength) * radius,
            y: apex.y + ((anglePoint.y - apex.y) / secondLength) * radius,
          }
        : radiusPoint
    return {
      outlines,
      segments: [
        { a: apex, b: radiusPoint },
        { a: apex, b: secondRay },
      ],
    }
  }
}

/** 黄金螺旋：中心 + 边锚点；半径每四分之一圈乘 φ。 */
class FibSpiralType extends BaseDrawingType {
  readonly kind = 'fib-spiral' as const
  readonly label = '斐波那契螺旋'
  readonly group = 'fibonacci'

  override extent() { return UNBOUNDED_DRAWING_EXTENT }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  /** 螺旋只画路径，不渲染文字，不提供文字设置。 */
  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ strokeColor: false, text: false })
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 2)
    if (!anchors) return null
    const points = projectPoints(projection, anchors)
    if (!points || points.length < 2) return null
    const spiral = spiralPoints(points[0]!, points[1]!)
    if (!spiral || spiral.length < 2) return null
    return { outlines: [{ points: spiral, closed: false }] }
  }
}

function fanExtent(drawing: ResolvedDrawingObject) {
  const [first, second] = drawing.anchors
  return first && second ? anchorExtent(drawing.anchors, second.index >= first.index ? 'right' : 'left') : UNBOUNDED_DRAWING_EXTENT
}

/** 供注册表一次性加入的全部种类。 */
export const EXTRA_FIB_TYPES: ReadonlyArray<BaseDrawingType> = Object.freeze([
  new FibFanType(),
  new FibTimeZonesType(),
  new FibChannelType(),
  new FibSpeedFanType(),
  new TrendFibTimeType(),
  new FibCirclesType(),
  new FibArcsType(),
  new FibWedgeType(),
  new FibSpiralType(),
])
