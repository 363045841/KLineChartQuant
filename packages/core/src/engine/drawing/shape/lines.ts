/**
 * 线条族形状：趋势线、射线、延长线、信息线、角度线、箭头与单锚点直线。
 *
 * 所有屏幕坐标由 DrawingProjection 的单轴投影直接给出；形状不再构造锚点。
 */

import type { DrawingLabelTarget, LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import type { SettingsSchema } from '@/foundation/settings/index.js'
import { UNBOUNDED_DRAWING_EXTENT } from '../geometry/impl/drawingExtent.js'
import { LINE_LABEL_BASELINE } from '../geometry/impl/labelLayout.js'
import type { DrawingHorizontalExtent, DrawingKind, ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  compactSegments,
  isDegenerate,
  isPointAnchor,
  pointAnchorSpec,
  projectPoints,
  segment,
} from './base.js'
import { extendField } from './settings.js'
import type { AnchorSpec, DrawingGroupId, DrawingProjection, ShapeGeometry } from './types.js'

/** 正数显式加 `+`；非有限值按 0 输出。 */
function formatSigned(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0'
  const fixed = value.toFixed(digits)
  return value > 0 ? `+${fixed}` : fixed
}

/** 两个锚点的公共基类：投影失败或重合时不产生几何。 */
abstract class TwoPointShape extends BaseDrawingType {
  readonly group: DrawingGroupId = 'lines'

  protected segmentOf(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): { a: Point; b: Point } | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    const [a, b] = points
    return isDegenerate(a!, b!) ? null : { a: a!, b: b! }
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = this.segmentOf(drawing, projection)
    if (!points) return null
    return {
      segments: [
        {
          a: points.a,
          b: points.b,
          labelTarget: 'line',
          extend: drawing.extend ?? this.defaultExtend,
        },
      ],
    }
  }
}

/** 趋势线。 */
export class TrendLineType extends TwoPointShape {
  readonly kind = 'trend-line' as const
  readonly label = '趋势线'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }
  override settings(): SettingsSchema {
    const schema = super.settings()
    return { fields: [...schema.fields, extendField()] }
  }
}

/** 射线。 */
export class RayType extends TwoPointShape {
  readonly kind = 'ray' as const
  readonly label = '射线'
  override readonly defaultExtend: LineExtend = 'right'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }
  override settings(): SettingsSchema {
    const schema = super.settings()
    return { fields: [...schema.fields, extendField()] }
  }
}

/** 延长线。 */
export class ExtendedLineType extends TwoPointShape {
  readonly kind = 'extended-line' as const
  readonly label = '延长线'
  override readonly defaultExtend: LineExtend = 'both'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }
  override settings(): SettingsSchema {
    const schema = super.settings()
    return { fields: [...schema.fields, extendField()] }
  }
}

/** 信息线：线段 + 价差/涨跌幅/bar 数/角度读数。 */
export class InfoLineType extends TwoPointShape {
  readonly kind = 'info-line' as const
  readonly label = '信息线'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = this.segmentOf(drawing, projection)
    if (!points) return null
    const [first, second] = drawing.anchors
    if (!first || !second || !isPointAnchor(first) || !isPointAnchor(second)) return null
    const firstPrice = first.price
    const secondPrice = second.price
    const bars = Math.round(second.index) - Math.round(first.index)
    const delta = secondPrice - firstPrice
    const percent = firstPrice !== 0 ? (delta / firstPrice) * 100 : 0
    const angle = Math.atan2(points.b.y - points.a.y, points.b.x - points.a.x) * (180 / Math.PI)
    const text = `${formatSigned(delta)} (${formatSigned(percent)}%)  ${bars} bars  ${formatSigned(angle)}°`
    return {
      segments: [
        {
          a: points.a,
          b: points.b,
          labelTarget: 'line',
          text,
          textBaseline: LINE_LABEL_BASELINE,
        },
      ],
    }
  }
}

/** 角度线：射线 + 起点角度读数。 */
export class TrendAngleType extends TwoPointShape {
  readonly kind = 'trendangle' as const
  readonly label = '角度线'
  override readonly defaultExtend: LineExtend = 'right'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }
  override settings(): SettingsSchema {
    const schema = super.settings()
    return { fields: [...schema.fields, extendField()] }
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = this.segmentOf(drawing, projection)
    if (!points) return null
    const degrees = Math.round(
      (Math.atan2(points.a.y - points.b.y, points.b.x - points.a.x) * 180) / Math.PI,
    )
    return {
      segments: [
        {
          a: points.a,
          b: points.b,
          labelTarget: 'line',
          extend: drawing.extend ?? this.defaultExtend,
        },
      ],
      texts: [
        {
          value: `${degrees}°`,
          point: { x: points.a.x + 6, y: points.a.y - 6 },
          align: 'left',
          baseline: 'bottom',
        },
      ],
    }
  }
}

/** 箭头。 */
export class ArrowType extends TwoPointShape {
  readonly kind = 'arrow' as const
  readonly label = '箭头'
  override readonly group = 'annotations'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = this.segmentOf(drawing, projection)
    if (!points) return null
    return { arrows: [{ start: points.a, end: points.b, labelTarget: 'line' }] }
  }
}

/** 单锚点直线族：水平线、水平射线、垂直线、十字线。 */
export class SingleAnchorLineType extends BaseDrawingType {
  readonly kind: DrawingKind
  readonly label: string
  readonly group = 'lines'
  override readonly axisLabels: 'both' | 'price' | 'time'

  constructor(kind: DrawingKind, label: string, axisLabels: 'both' | 'price' | 'time') {
    super()
    this.kind = kind
    this.label = label
    this.axisLabels = axisLabels
  }

  override anchorSpec(): AnchorSpec {
    if (this.kind === 'horizontal-line') {
      return {
        inputs: [{ role: 'price', free: 'y', storage: 'horizontal' }],
        slots: [{ role: 'price', free: 'y', storage: 'horizontal' }],
        materialize: (anchors) => anchors.map((anchor) => ({ ...anchor })),
      }
    }
    if (this.kind === 'vertical-line') {
      return {
        inputs: [{ role: 'time', free: 'x', storage: 'vertical' }],
        slots: [{ role: 'time', free: 'x', storage: 'vertical' }],
        materialize: (anchors) => anchors.map((anchor) => ({ ...anchor })),
      }
    }
    return pointAnchorSpec(1)
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return this.kind === 'cross-line' ? ['horizontal', 'vertical'] : ['line']
  }

  override extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    const anchor = drawing.anchors[0]
    if (this.kind === 'horizontal-line' || this.kind === 'cross-line') {
      return UNBOUNDED_DRAWING_EXTENT
    }
    if (!anchor || !Number.isFinite(anchor.index)) return UNBOUNDED_DRAWING_EXTENT
    if (this.kind === 'horizontal-ray') return { start: anchor.index, end: null }
    return { start: anchor.index, end: anchor.index }
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const anchor = drawing.anchors[0]
    if (!anchor) return null
    const x = projection.xOf(anchor.index)
    const y = anchor.type === 'vertical' ? Number.NaN : projection.yOf(anchor.price)
    const hasX = Number.isFinite(x)
    const hasY = Number.isFinite(y)
    if (
      this.kind === 'vertical-line' ? !hasX : this.kind === 'cross-line' ? !hasX || !hasY : !hasY
    ) {
      return null
    }
    const right = projection.plotWidth
    const bottom = projection.paneHeight
    const segments = compactSegments([
      this.kind === 'horizontal-line'
        ? segment({ x: 0, y }, { x: right, y }, 'line')
        : this.kind === 'horizontal-ray'
          ? segment({ x, y }, { x: right, y }, 'line')
          : this.kind === 'vertical-line'
            ? segment({ x, y: 0 }, { x, y: bottom }, 'line')
            : this.kind === 'cross-line'
              ? segment({ x: 0, y }, { x: right, y }, 'horizontal')
              : null,
      this.kind === 'cross-line' ? segment({ x, y: 0 }, { x, y: bottom }, 'vertical') : null,
    ])
    return { segments }
  }
}
