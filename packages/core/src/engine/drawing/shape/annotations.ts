/**
 * 标注族形状：斐波那契回撤、矩形与文本。
 *
 * 斐波那契档位是形状参数，由 codec 严格解析；文本工具的文字来自脚本或命名标签。
 */

import type { DrawingLabelTarget } from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { Point } from '@/foundation/geometry/index.js'
import { UNBOUNDED_DRAWING_EXTENT } from '../geometry/impl/drawingExtent.js'
import { DEFAULT_FIB_LEVELS, fibLabelTarget, fibLevelLines } from '../geometry/impl/fibLevels.js'
import {
  resolveFibLabelLayout,
  resolvePointLabelLayout,
  resolveRectLabelLayout,
} from '../geometry/impl/labelLayout.js'
import { rectangleGeometry } from '../geometry/impl/rectangleGeometry.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingLabels,
  PersistedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  pointAnchorSpec,
  projectPoint,
  projectPoints,
} from './base.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeGeometry,
  ShapeText,
  ShapeSegment,
  TypedParamsCodec,
} from './types.js'

/** 斐波那契参数：覆盖默认档位。 */
type FibRetracementParams = { levels: number[] }

/** 解析档位：必须是有限数字数组；空数组按默认档位处理。 */
const FIB_RETRACEMENT_PARAMS: TypedParamsCodec<FibRetracementParams> = {
  defaults: () => ({ levels: [...DEFAULT_FIB_LEVELS] }),
  parse: (raw) => {
    const levels = raw.levels
    if (levels === undefined) return { levels: [...DEFAULT_FIB_LEVELS] }
    if (!Array.isArray(levels) || levels.some((value) => typeof value !== 'number' || !Number.isFinite(value))) {
      throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, 'Fib levels must be finite numbers.', {
        details: { value: typeof levels === 'string' ? levels : null },
      })
    }
    return { levels: levels.length === 0 ? [...DEFAULT_FIB_LEVELS] : [...levels] }
  },
  fields: () => [],
}

/** 斐波那契回撤：两锚点区间上的水平档位与读数。 */
export class FibRetracementType extends BaseDrawingType {
  readonly kind = 'fib-retracement' as const
  readonly label = '斐波那契回撤'
  readonly group = 'annotations'

  protected override paramsCodec(): TypedParamsCodec<FibRetracementParams> {
    return FIB_RETRACEMENT_PARAMS
  }

  override labelTargets(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[] {
    return FIB_RETRACEMENT_PARAMS.parse(params).levels.map(fibLabelTarget)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    const [a, b] = points as [Point, Point]
    const { levels } = FIB_RETRACEMENT_PARAMS.parse(drawing.params)
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const level of fibLevelLines(levels, a, b)) {
      segments.push({
        a: { x: level.left, y: level.y },
        b: { x: level.right, y: level.y },
        labelTarget: fibLabelTarget(level.ratio),
      })
      const layout = resolveFibLabelLayout(level.right, level.y)
      texts.push({
        value: `${(level.ratio * 100).toFixed(1)}%`,
        point: layout.point,
        baseline: layout.baseline,
      })
    }
    return { segments, texts }
  }
}

/** 矩形：两个对角锚点物化为四角，填充 + 四条边。 */
export class RectangleType extends BaseDrawingType {
  readonly kind = 'rectangle' as const
  readonly label = '矩形'
  readonly group = 'annotations'

  override styleSpec() {
    return defaultStyleSpec({ fill: true })
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['top', 'right', 'bottom', 'left', 'inside']
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2, 4, (anchors, createAnchorId) => {
      const [first, second] = anchors
      if (!first || !second) return [...anchors]
      const timeOf = (anchor: PersistedDrawingAnchor): number => Number(anchor.time)
      const priceOf = (anchor: PersistedDrawingAnchor): number => anchor.price ?? 0
      const [leftTime, rightTime] =
        timeOf(first) <= timeOf(second)
          ? [timeOf(first), timeOf(second)]
          : [timeOf(second), timeOf(first)]
      const [topPrice, bottomPrice] =
        priceOf(first) >= priceOf(second)
          ? [priceOf(first), priceOf(second)]
          : [priceOf(second), priceOf(first)]
      const point = (time: number, price: number): PersistedDrawingAnchor => ({
        id: createAnchorId(),
        type: 'point',
        time,
        price,
      })
      return [
        point(leftTime, topPrice),
        point(rightTime, topPrice),
        point(rightTime, bottomPrice),
        point(leftTime, bottomPrice),
      ]
    })
  }

  lineHandles() {
    return [
      { from: 0, to: 1, handle: 'price' as const, labelTarget: 'top' as const },
      { from: 1, to: 2, handle: 'time' as const, labelTarget: 'right' as const },
      { from: 2, to: 3, handle: 'price' as const, labelTarget: 'bottom' as const },
      { from: 3, to: 0, handle: 'time' as const, labelTarget: 'left' as const },
    ]
  }

  override dragFollowers(index: number): readonly MovingAnchor[] {
    return [
      { index },
      { index: 3 - index, follow: { time: 1, price: 0 } },
      { index: index ^ 1, follow: { time: 0, price: 1 } },
    ]
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 4) return null
    const [topLeft, topRight, bottomRight, bottomLeft] = points as [Point, Point, Point, Point]
    const { points: fill, edges } = rectangleGeometry(
      [topLeft, topRight, bottomRight, bottomLeft],
      drawing.extend,
      projection.scrollLeft,
      projection.scrollLeft + projection.plotWidth,
    )
    const texts: ShapeText[] = []
    if (drawing.text && drawing.text.value !== '') {
      const layout = resolveRectLabelLayout(topLeft, topRight, bottomLeft, drawing.text)
      texts.push({
        value: drawing.text.value,
        point: layout.point,
        align: layout.align,
        baseline: layout.baseline,
      })
    }
    return {
      areas: [{ points: fill, role: 'fill', labelTarget: 'inside' }],
      segments: edges.map((edge) => ({
        a: edge.a,
        b: edge.b,
        labelTarget: edge.labelTarget,
      })),
      ...(texts.length === 0 ? {} : { texts }),
    }
  }
}

/** 文本工具：单锚点，文字来自脚本 text 或 labels.inside。 */
export class LabelType extends BaseDrawingType {
  readonly kind = 'label' as const
  readonly label = '文本'
  readonly group = 'annotations'

  override styleSpec() {
    return defaultStyleSpec({ editable: [] })
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(1)
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['inside']
  }

  override defaultLabels(): DrawingLabels {
    return { inside: { text: '文本', position: 'start' } }
  }

  override extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    const anchor = drawing.anchors[0]
    if (!anchor || !Number.isFinite(anchor.index)) return UNBOUNDED_DRAWING_EXTENT
    return { start: anchor.index, end: anchor.index }
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const anchor = drawing.anchors[0]
    if (!anchor) return null
    const point = projectPoint(projection, anchor)
    if (!point) return null
    const script = drawing.text
    const label = drawing.labels?.inside
    const text =
      script && script.value !== ''
        ? script
        : label && label.text !== ''
          ? {
              value: label.text,
              align:
                label.position === 'start'
                  ? ('left' as const)
                  : label.position === 'end'
                    ? ('right' as const)
                    : ('center' as const),
              verticalAlign: 'middle' as const,
            }
          : null
    if (!text) return null
    const layout = resolvePointLabelLayout(point, text)
    return {
      texts: [
        {
          value: text.value,
          point: layout.point,
          align: layout.align,
          baseline: layout.baseline,
        },
      ],
    }
  }
}
