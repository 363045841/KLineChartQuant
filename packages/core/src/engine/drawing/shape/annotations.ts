/**
 * 标注族形状：矩形与文本。
 *
 * 文本工具的文字来自脚本或命名标签；Fib 族已拆到 fib.ts。
 */

import type { DrawingLabelTarget } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import { UNBOUNDED_DRAWING_EXTENT } from '../geometry/impl/drawingExtent.js'
import { resolvePointLabelLayout, resolveRectLabelLayout } from '../geometry/impl/labelLayout.js'
import { rectangleGeometry } from '../geometry/impl/rectangleGeometry.js'
import type {
  DrawingHorizontalExtent,
  DrawingLabels,
  PersistedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import {
  anchorTimestamp,
  BaseDrawingType,
  defaultStyleSpec,
  invalidDrawingParams,
  isPointAnchor,
  linkedPointSlot,
  pointAnchorSpec,
  pointSlot,
  projectPoint,
  projectPoints,
} from './base.js'
import type { AnchorSpec, DrawingProjection, ShapeGeometry, ShapeText } from './types.js'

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
    const first = pointSlot('first')
    const second = pointSlot('second')
    return {
      inputs: [first, second],
      // 四角共享行列坐标：左右两条 time、上下两条 price。
      slots: [
        pointSlot('topLeft'),
        linkedPointSlot('topRight', { price: 'topLeft' }),
        linkedPointSlot('bottomRight', { time: 'topRight', price: 'bottomLeft' }),
        linkedPointSlot('bottomLeft', { time: 'topLeft' }),
      ],
      materialize: (anchors, createAnchorId) => {
        const [first, second] = anchors
        if (!first || !second) return [...anchors]
        if (!isPointAnchor(first) || !isPointAnchor(second)) {
          invalidDrawingParams('rectangle', 'Rectangle corners must be point anchors.')
        }
        const firstTime = anchorTimestamp(first)
        const secondTime = anchorTimestamp(second)
        const [leftTime, rightTime] =
          firstTime <= secondTime ? [firstTime, secondTime] : [secondTime, firstTime]
        const [topPrice, bottomPrice] =
          first.price >= second.price ? [first.price, second.price] : [second.price, first.price]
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
      },
    }
  }

  lineHandles() {
    return [
      { from: 0, to: 1, handle: 'price' as const, labelTarget: 'top' as const },
      { from: 1, to: 2, handle: 'time' as const, labelTarget: 'right' as const },
      { from: 2, to: 3, handle: 'price' as const, labelTarget: 'bottom' as const },
      { from: 3, to: 0, handle: 'time' as const, labelTarget: 'left' as const },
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
    return defaultStyleSpec({ stroke: false, text: true })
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
