/**
 * 内置用户绘图：每个 kind 一个 DrawingType 类，自己声明锚点、几何、标签、手柄与拖拽约束。
 *
 * 绘制、命中、手柄都读同一份 ShapeGeometry；不再有按 kind 分派的定义表、命中分支或线表。
 */

import type { DrawingLabelTarget, LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import { anchorExtent, UNBOUNDED_DRAWING_EXTENT } from '../geometry/impl/drawingExtent.js'
import { fibLabelTarget, fibLevelLines } from '../geometry/impl/fibLevels.js'
import {
  LINE_LABEL_BASELINE,
  resolveFibLabelLayout,
  resolvePointLabelLayout,
  resolveRectLabelLayout,
} from '../geometry/impl/labelLayout.js'
import {
  arcOutline,
  circleOutline,
  curveOutline,
  ellipseOutline,
  rotatedRectOutline,
} from '../geometry/impl/outline.js'
import { rectangleGeometry } from '../geometry/impl/rectangleGeometry.js'
import { computeRegressionChannel } from '../geometry/impl/regressionChannel.js'
import type { DrawingLine } from '../geometry/types.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingHorizontalExtent,
  DrawingKind,
  DrawingLabels,
  PersistedDrawingAnchor,
  PointDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import { BaseDrawingType, isDegenerate, pointSlot, projectPoint, projectPoints } from './base.js'
import type { AnchorSchema, ShapeContext, ShapeGeometry, ShapeSegment, ShapeText } from './types.js'

/** 输入 n 个锚点、持久化为 count 个两轴自由点锚点。 */
function pointSchema(input: 1 | 2 | 3, count: number): AnchorSchema {
  return {
    input,
    slots: Array.from({ length: count }, (_, index) => pointSlot(`p${index + 1}`)),
  }
}

/** 正数显式加 `+`；非有限值按 0 输出。 */
function formatSigned(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '0'
  const fixed = value.toFixed(digits)
  return value > 0 ? `+${fixed}` : fixed
}

/** 由两个屏幕点生成线段；重合时不产生线段。 */
function segment(
  a: Point,
  b: Point,
  labelTarget?: DrawingLabelTarget,
  extend?: LineExtend,
): ShapeSegment | null {
  if (isDegenerate(a, b)) return null
  return {
    a,
    b,
    ...(labelTarget === undefined ? {} : { labelTarget }),
    ...(extend === undefined ? {} : { extend }),
  }
}

/** 过滤掉空线段。 */
function compactSegments(items: ReadonlyArray<ShapeSegment | null>): ShapeSegment[] {
  return items.filter((item): item is ShapeSegment => item !== null)
}

/** 两个锚点的公共基类：投影失败或重合时不产生几何。 */
abstract class TwoPointShape extends BaseDrawingType {
  readonly group = 'lines'

  protected segmentOf(
    drawing: ResolvedDrawingObject,
    context: ShapeContext,
  ): { a: Point; b: Point } | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    const [a, b] = points
    return isDegenerate(a!, b!) ? null : { a: a!, b: b! }
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = this.segmentOf(drawing, context)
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
}

/** 射线。 */
export class RayType extends TwoPointShape {
  readonly kind = 'ray' as const
  readonly label = '射线'
  override readonly defaultExtend: LineExtend = 'right'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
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
}

/** 信息线：线段 + 价差/涨跌幅/bar 数/角度读数。 */
export class InfoLineType extends TwoPointShape {
  readonly kind = 'info-line' as const
  readonly label = '信息线'
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = this.segmentOf(drawing, context)
    if (!points) return null
    const [first, second] = drawing.anchors
    if (!first || !second) return null
    const firstPrice = first.price ?? 0
    const secondPrice = second.price ?? 0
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

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = this.segmentOf(drawing, context)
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
  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['line']
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = this.segmentOf(drawing, context)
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

  override anchorSchema(): AnchorSchema {
    if (this.kind === 'horizontal-line') {
      return { input: 1, slots: [{ role: 'price', free: 'y', storage: 'horizontal' }] }
    }
    if (this.kind === 'vertical-line') {
      return { input: 1, slots: [{ role: 'time', free: 'x', storage: 'vertical' }] }
    }
    return pointSchema(1, 1)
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

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const anchor = drawing.anchors[0]
    if (!anchor) return null
    const point = context.toScreen(anchor)
    const hasX = Number.isFinite(point.x)
    const hasY = Number.isFinite(point.y)
    if (
      this.kind === 'vertical-line' ? !hasX : this.kind === 'cross-line' ? !hasX || !hasY : !hasY
    ) {
      return null
    }
    const right = context.viewport.plotWidth
    const bottom = context.pane.height
    const segments = compactSegments([
      this.kind === 'horizontal-line'
        ? segment({ x: 0, y: point.y }, { x: right, y: point.y }, 'line')
        : this.kind === 'horizontal-ray'
          ? segment(point, { x: right, y: point.y }, 'line')
          : this.kind === 'vertical-line'
            ? segment({ x: point.x, y: 0 }, { x: point.x, y: bottom }, 'line')
            : this.kind === 'cross-line'
              ? segment({ x: 0, y: point.y }, { x: right, y: point.y }, 'horizontal')
              : null,
      this.kind === 'cross-line'
        ? segment({ x: point.x, y: 0 }, { x: point.x, y: bottom }, 'vertical')
        : null,
    ])
    return { segments }
  }
}

/** 斐波那契回撤：两锚点区间上的水平档位与读数。 */
export class FibRetracementType extends BaseDrawingType {
  readonly kind = 'fib-retracement' as const
  readonly label = '斐波那契回撤'
  readonly group = 'annotations'

  override labelTargets(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[] {
    const levels = (params as { levels?: readonly number[] }).levels
    return (levels && levels.length > 0 ? levels : [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]).map(
      fibLabelTarget,
    )
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    const [a, b] = points as [Point, Point]
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const level of fibLevelLines(drawing.params, a, b)) {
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
  override readonly filled = true

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['top', 'right', 'bottom', 'left', 'inside']
  }

  override anchorSchema(): AnchorSchema {
    return pointSchema(2, 4)
  }

  override materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    createAnchorId: () => string,
  ): PersistedDrawingAnchor[] {
    const [first, second] = anchors
    if (!first || !second) return [...anchors]
    const timeOf = (anchor: PersistedDrawingAnchor): number =>
      anchor.type === 'vertical' ? Number(anchor.time) : Number(anchor.time)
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
  }

  lineHandles(): readonly DrawingLine[] {
    return [
      { from: 0, to: 1, handle: 'price', labelTarget: 'top' },
      { from: 1, to: 2, handle: 'time', labelTarget: 'right' },
      { from: 2, to: 3, handle: 'price', labelTarget: 'bottom' },
      { from: 3, to: 0, handle: 'time', labelTarget: 'left' },
    ]
  }

  override dragFollowers(index: number): readonly MovingAnchor[] {
    return [
      { index },
      { index: 3 - index, follow: { time: 1, price: 0 } },
      { index: index ^ 1, follow: { time: 0, price: 1 } },
    ]
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = projectPoints(context, drawing.anchors)
    if (!points || points.length < 4) return null
    const [topLeft, topRight, bottomRight, bottomLeft] = points as [Point, Point, Point, Point]
    const { points: fill, edges } = rectangleGeometry(
      [topLeft, topRight, bottomRight, bottomLeft],
      drawing.extend,
      context.viewport.scrollLeft,
      context.viewport.scrollLeft + context.viewport.plotWidth,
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
      fills: [{ points: fill, labelTarget: 'inside' }],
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

  override anchorSchema(): AnchorSchema {
    return pointSchema(1, 1)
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

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const anchor = drawing.anchors[0]
    if (!anchor) return null
    const point = projectPoint(context, anchor)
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

/** 平行通道：三输入锚点物化为两条平行线 + 填充带。 */
export class ParallelChannelType extends BaseDrawingType {
  readonly kind = 'parallel-channel' as const
  readonly label = '平行通道'
  readonly group = 'channels'
  override readonly filled = true

  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 4)
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['base', 'opposite', 'median', 'inside']
  }

  override materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    createAnchorId: () => string,
  ): PersistedDrawingAnchor[] {
    const [first, second, third] = anchors
    if (!first || !second || !third) return [...anchors]
    const point = (source: PersistedDrawingAnchor, price: number): PersistedDrawingAnchor => ({
      id: createAnchorId(),
      type: 'point',
      time: Number(source.time),
      price,
    })
    return [
      first,
      second,
      point(first, (third.price ?? 0) - ((second.price ?? 0) - (first.price ?? 0))),
      point(second, third.price ?? 0),
    ]
  }

  lineHandles(): readonly DrawingLine[] {
    return [
      { from: 0, to: 1, handle: 'price', labelTarget: 'base' },
      { from: 2, to: 3, handle: 'price', labelTarget: 'opposite' },
    ]
  }

  override dragFollowers(index: number): readonly MovingAnchor[] {
    const role = index % 2
    return [{ index: role }, { index: role + 2 }]
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = projectPoints(context, drawing.anchors)
    if (!points || points.length < 4) return null
    const [p1, p2, p3, p4] = points as [Point, Point, Point, Point]
    const extend = (drawing.params as { extend?: LineExtend }).extend ?? 'none'
    return {
      fills: [{ points: [p1, p2, p4, p3], labelTarget: 'inside' }],
      segments: [
        { a: p1, b: p2, labelTarget: 'base', extend },
        { a: p3, b: p4, labelTarget: 'opposite', extend },
        {
          a: { x: (p1.x + p3.x) / 2, y: (p1.y + p3.y) / 2 },
          b: { x: (p2.x + p4.x) / 2, y: (p2.y + p4.y) / 2 },
          labelTarget: 'median',
          dashed: true,
        },
      ],
    }
  }
}

/** 平滑顶底：斜边 + 水平边。 */
export class FlatLineType extends BaseDrawingType {
  readonly kind = 'flat-line' as const
  readonly label = '平滑顶底'
  readonly group = 'channels'
  override readonly filled = true

  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 4)
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['base', 'opposite', 'inside']
  }

  override materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    createAnchorId: () => string,
  ): PersistedDrawingAnchor[] {
    const [first, second, third] = anchors
    if (!first || !second || !third) return [...anchors]
    const timeOf = (a: PersistedDrawingAnchor): number => Number(a.time)
    return [
      first,
      second,
      { id: createAnchorId(), type: 'point', time: timeOf(first), price: third.price ?? 0 },
      { id: createAnchorId(), type: 'point', time: timeOf(second), price: third.price ?? 0 },
    ]
  }

  lineHandles(): readonly DrawingLine[] {
    return [
      { from: 0, to: 1, handle: 'price', labelTarget: 'base' },
      { from: 2, to: 3, handle: 'price', labelTarget: 'opposite' },
    ]
  }

  override dragFollowers(index: number): readonly MovingAnchor[] {
    if (index < 2) return [{ index }, { index: index + 2, follow: { time: 1, price: 0 } }]
    return [
      { index },
      { index: index - 2, follow: { time: 1, price: 0 } },
      { index: index === 2 ? 3 : 2, follow: { time: 0, price: 1 } },
    ]
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = projectPoints(context, drawing.anchors)
    if (!points || points.length < 4) return null
    const [p1, p2, h1, h2] = points as [Point, Point, Point, Point]
    return {
      fills: [{ points: [p1, p2, h2, h1], labelTarget: 'inside' }],
      segments: [
        { a: p1, b: p2, labelTarget: 'base' },
        { a: h1, b: h2, labelTarget: 'opposite' },
      ],
    }
  }
}

/** 不相交通道：两条独立线段 + 填充。 */
export class DisjointChannelType extends BaseDrawingType {
  readonly kind = 'disjoint-channel' as const
  readonly label = '不相交通道'
  readonly group = 'channels'
  override readonly filled = true

  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 4)
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['base', 'opposite', 'inside']
  }

  override materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    createAnchorId: () => string,
  ): PersistedDrawingAnchor[] {
    const [first, second, third] = anchors
    if (!first || !second || !third) return [...anchors]
    const timeOf = (a: PersistedDrawingAnchor): number => Number(a.time)
    return [
      first,
      second,
      { id: createAnchorId(), type: 'point', time: timeOf(second), price: third.price ?? 0 },
      {
        id: createAnchorId(),
        type: 'point',
        time: timeOf(first),
        price: (third.price ?? 0) + ((second.price ?? 0) - (first.price ?? 0)),
      },
    ]
  }

  lineHandles(): readonly DrawingLine[] {
    return [
      { from: 0, to: 1, handle: 'price', labelTarget: 'base' },
      { from: 2, to: 3, handle: 'price', labelTarget: 'opposite' },
    ]
  }

  override dragFollowers(index: number): readonly MovingAnchor[] {
    const partners = [3, 2, 1, 0]
    return [{ index }, { index: partners[index]!, follow: { time: 1, price: -1 } }]
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = projectPoints(context, drawing.anchors)
    if (!points || points.length < 4) return null
    const [a0, a1, a2, a3] = points as [Point, Point, Point, Point]
    return {
      fills: [{ points: [a0, a1, a2, a3], labelTarget: 'inside' }],
      segments: [
        { a: a0, b: a1, labelTarget: 'base' },
        { a: a2, b: a3, labelTarget: 'opposite' },
      ],
    }
  }
}

/** 回归通道：线性回归中轨 + 上下轨 + 填充。 */
export class RegressionChannelType extends BaseDrawingType {
  readonly kind = 'regression-channel' as const
  readonly label = '回归趋势'
  readonly group = 'channels'
  override readonly filled = true
  override readonly clampAnchorToDataEnd = true
  override readonly clampBodyToDataEnd = true

  /** 两个锚点只框时间范围；价格由回归拟合决定，手柄只允许水平移动。 */
  override anchorSchema(): AnchorSchema {
    return { input: 2, slots: [pointSlot('start', 'x'), pointSlot('end', 'x')] }
  }

  override defaultParams(): Readonly<Record<string, unknown>> {
    return Object.freeze({ sigma: 2 })
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['median', 'upper', 'lower', 'inside']
  }

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const [first, second] = drawing.anchors
    if (!first || !second) return null
    const data = context.seriesData
    const indexOf = (anchor: ResolvedDrawingAnchor): number | null => {
      const index = Math.round(anchor.index)
      return index >= 0 && index < data.length ? index : null
    }
    const firstIndex = indexOf(first)
    const secondIndex = indexOf(second)
    if (firstIndex === null || secondIndex === null) return null
    // 左端/右端按时间排序，拟合值也按这个方向取，避免反向拖拽后通道左右颠倒。
    const leftFirst = firstIndex <= secondIndex
    const leftIndex = leftFirst ? firstIndex : secondIndex
    const rightIndex = leftFirst ? secondIndex : firstIndex
    const sigma = typeof drawing.params.sigma === 'number' ? drawing.params.sigma : 2
    const regression = computeRegressionChannel(
      data.map((item) => item.close),
      leftIndex,
      rightIndex,
      sigma,
    )
    if (!regression) return null
    const { firstValue, secondValue, offset } = regression
    const makeAnchor = (
      price: number,
      index: number,
      id: string,
    ): PointDrawingAnchor & { index: number } => ({
      id,
      type: 'point',
      index,
      time: data[index]!.timestamp,
      price,
    })
    const start = makeAnchor(firstValue, leftIndex, `${drawing.id}-reg-start`)
    const end = makeAnchor(secondValue, rightIndex, `${drawing.id}-reg-end`)
    const upperStart = { ...start, price: firstValue + offset }
    const upperEnd = { ...end, price: secondValue + offset }
    const lowerStart = { ...start, price: firstValue - offset }
    const lowerEnd = { ...end, price: secondValue - offset }
    const middleA = context.toScreen(start)
    const middleB = context.toScreen(end)
    const upperA = context.toScreen(upperStart)
    const upperB = context.toScreen(upperEnd)
    const lowerA = context.toScreen(lowerStart)
    const lowerB = context.toScreen(lowerEnd)
    const leftAnchorIndex = leftFirst ? 0 : 1
    const rightAnchorIndex = leftFirst ? 1 : 0
    return {
      fills: [{ points: [upperA, upperB, lowerB, lowerA], labelTarget: 'inside' }],
      segments: [
        { a: middleA, b: middleB, labelTarget: 'median', dashed: true },
        { a: upperA, b: upperB, labelTarget: 'upper' },
        { a: lowerA, b: lowerB, labelTarget: 'lower' },
      ],
      computedAnchors: [start, end],
      handles: [
        { point: middleA, anchorIndex: leftAnchorIndex },
        { point: middleB, anchorIndex: rightAnchorIndex },
      ],
      priceRange: {
        min: Math.min(firstValue, secondValue) - offset,
        max: Math.max(firstValue, secondValue) + offset,
      },
    }
  }
}

/** 轮廓图形族：三角形、椭圆、圆、圆弧、曲线、旋转矩形。 */
abstract class OutlineShape extends BaseDrawingType {
  readonly group = 'shapes'

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['inside']
  }

  protected abstract outline(drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null
  protected abstract closed(): boolean

  override geometry(drawing: ResolvedDrawingObject, context: ShapeContext): ShapeGeometry | null {
    const points = this.outline(drawing, context)
    if (!points || points.length < 2) return null
    const closed = this.closed()
    return {
      ...(this.filled ? { fills: [{ points, labelTarget: 'inside' as const }] } : {}),
      outlines: [{ points, closed }],
    }
  }
}

/** 三角形。 */
export class TriangleType extends OutlineShape {
  readonly kind = 'triangle' as const
  readonly label = '三角形'
  override readonly filled = true
  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 3)
  }
  protected closed(): boolean {
    return true
  }
  protected outline(_drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null {
    return projectPoints(context, _drawing.anchors.slice(0, 3))
  }
}

/** 椭圆：两个对角点确定外接框。 */
export class EllipseType extends OutlineShape {
  readonly kind = 'ellipse' as const
  readonly label = '椭圆'
  override readonly filled = true
  protected closed(): boolean {
    return true
  }
  protected outline(drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    return ellipseOutline(points[0]!, points[1]!)
  }
}

/** 圆：圆心 + 圆周点。 */
export class CircleType extends OutlineShape {
  readonly kind = 'circle' as const
  readonly label = '圆'
  override readonly filled = true
  protected closed(): boolean {
    return true
  }
  protected outline(drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    return circleOutline(points[0]!, points[1]!)
  }
}

/** 圆弧：弦 + 拱顶；拱顶时间固定在弦中点。 */
export class ArcType extends OutlineShape {
  readonly kind = 'arc' as const
  readonly label = '圆弧'
  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 3)
  }

  override constrain(anchors: PersistedDrawingAnchor[]): void {
    const [first, second, apex] = anchors
    if (!first || !second || !apex) return
    if (first.type === 'vertical' || second.type === 'vertical' || apex.type === 'vertical') return
    apex.time = (Number(first.time) + Number(second.time)) / 2
  }

  override materialize(
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
    _createAnchorId: () => string,
  ): PersistedDrawingAnchor[] {
    const copy = anchors.map((anchor) => ({ ...anchor }))
    this.constrain(copy)
    return copy
  }

  protected closed(): boolean {
    return false
  }
  protected outline(drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 3))
    if (!points || points.length < 2) return null
    return arcOutline(points[0]!, points[1]!, points[2])
  }
}

/** 二次贝塞尔：起点、终点、控制点。 */
export class CurveType extends OutlineShape {
  readonly kind = 'curve' as const
  readonly label = '曲线'
  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 3)
  }
  protected closed(): boolean {
    return false
  }
  protected outline(drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 3))
    if (!points || points.length < 3) return null
    return curveOutline(points[0]!, points[1]!, points[2]!)
  }
}

/** 旋转矩形：基线两点 + 宽度点。 */
export class RotatedRectType extends OutlineShape {
  readonly kind = 'rotatedrect' as const
  readonly label = '旋转矩形'
  override readonly filled = true
  override anchorSchema(): AnchorSchema {
    return pointSchema(3, 3)
  }
  protected closed(): boolean {
    return true
  }
  protected outline(drawing: ResolvedDrawingObject, context: ShapeContext): Point[] | null {
    const points = projectPoints(context, drawing.anchors.slice(0, 3))
    if (!points || points.length < 3) return null
    return rotatedRectOutline(points[0]!, points[1]!, points[2]!)
  }
}
