/**
 * 轮廓族形状：三角形、椭圆、圆、圆弧、曲线与旋转矩形。
 *
 * 轮廓采样由 geometry/impl/outline 统一提供；填充与描边共用同一份点集。
 */

import type { DrawingLabelTarget } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import {
  arcOutline,
  circleOutline,
  curveOutline,
  ellipseOutline,
  rotatedRectOutline,
} from '../geometry/impl/outline.js'
import type { PersistedDrawingAnchor, ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  pointAnchorSpec,
  projectPoints,
} from './base.js'
import type { AnchorSpec, DrawingProjection, ShapeGeometry } from './types.js'

/** 轮廓图形族：三角形、椭圆、圆、圆弧、曲线、旋转矩形。 */
abstract class OutlineShape extends BaseDrawingType {
  readonly group = 'shapes'

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['inside']
  }

  override styleSpec() {
    return this.filled ? defaultStyleSpec({ fill: true }) : defaultStyleSpec()
  }

  protected abstract readonly filled: boolean
  protected abstract outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null
  protected abstract closed(): boolean

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = this.outline(drawing, projection)
    if (!points || points.length < 2) return null
    const closed = this.closed()
    return {
      ...(this.filled
        ? { areas: [{ points, role: 'fill' as const, labelTarget: 'inside' as const }] }
        : {}),
      outlines: [{ points, closed }],
    }
  }
}

/** 三角形。 */
export class TriangleType extends OutlineShape {
  readonly kind = 'triangle' as const
  readonly label = '三角形'
  protected readonly filled = true

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }
  protected closed(): boolean {
    return true
  }
  protected outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null {
    return projectPoints(projection, drawing.anchors.slice(0, 3))
  }
}

/** 椭圆：两个对角点确定外接框。 */
export class EllipseType extends OutlineShape {
  readonly kind = 'ellipse' as const
  readonly label = '椭圆'
  protected readonly filled = true
  protected closed(): boolean {
    return true
  }
  protected outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    return ellipseOutline(points[0]!, points[1]!)
  }
}

/** 圆：圆心 + 圆周点。 */
export class CircleType extends OutlineShape {
  readonly kind = 'circle' as const
  readonly label = '圆'
  protected readonly filled = true
  protected closed(): boolean {
    return true
  }
  protected outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    return circleOutline(points[0]!, points[1]!)
  }
}

/** 圆弧：弦 + 拱顶；拱顶时间固定在弦中点。 */
export class ArcType extends OutlineShape {
  readonly kind = 'arc' as const
  readonly label = '圆弧'
  protected readonly filled = false

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3, 3, (anchors) => {
      const copy = anchors.map((anchor) => ({ ...anchor }))
      this.constrain(copy)
      return copy
    })
  }

  override constrain(anchors: PersistedDrawingAnchor[]): void {
    const [first, second, apex] = anchors
    if (!first || !second || !apex) return
    if (first.type === 'vertical' || second.type === 'vertical' || apex.type === 'vertical') return
    apex.time = (Number(first.time) + Number(second.time)) / 2
  }

  protected closed(): boolean {
    return false
  }
  protected outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 3))
    if (!points || points.length < 2) return null
    return arcOutline(points[0]!, points[1]!, points[2])
  }
}

/** 二次贝塞尔：起点、终点、控制点。 */
export class CurveType extends OutlineShape {
  readonly kind = 'curve' as const
  readonly label = '曲线'
  protected readonly filled = false

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }
  protected closed(): boolean {
    return false
  }
  protected outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 3))
    if (!points || points.length < 3) return null
    return curveOutline(points[0]!, points[1]!, points[2]!)
  }
}

/** 旋转矩形：基线两点 + 宽度点。 */
export class RotatedRectType extends OutlineShape {
  readonly kind = 'rotatedrect' as const
  readonly label = '旋转矩形'
  protected readonly filled = true

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }
  protected closed(): boolean {
    return true
  }
  protected outline(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): Point[] | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 3))
    if (!points || points.length < 3) return null
    return rotatedRectOutline(points[0]!, points[1]!, points[2]!)
  }
}
