/**
 * 通道族形状：平行通道、平滑顶底、不相交通道与回归通道。
 *
 * 复合通道的四个持久锚点由创建时的物化规则补齐；几何只读取已解析锚点。
 */

import type { DrawingLabelTarget, LineExtend } from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { Point } from '@/foundation/geometry/index.js'
import { computeRegressionChannel } from '../geometry/impl/regressionChannel.js'
import type { DrawingLine } from '../geometry/types.js'
import type { MovingAnchor } from '../interaction/types.js'
import type {
  DrawingKind,
  PersistedDrawingAnchor,
  PointDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  identityAnchorSpec,
  isDegenerate,
  pointAnchorSpec,
  pointSlot,
  projectPoints,
} from './base.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeGeometry,
  TypedParamsCodec,
} from './types.js'

/** 平行通道参数：两端是否向外延长。 */
type ParallelChannelParams = { extend: LineExtend }

/** 解析延长语义；非法值直接报错，不静默回退。 */
const PARALLEL_CHANNEL_PARAMS: TypedParamsCodec<ParallelChannelParams> = {
  defaults: () => ({ extend: 'none' }),
  parse: (raw) => {
    const value = raw.extend
    if (value === undefined) return { extend: 'none' }
    if (value === 'none' || value === 'left' || value === 'right' || value === 'both') {
      return { extend: value }
    }
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, 'Channel extend must be a line extend mode.', {
      details: { value: typeof value === 'string' ? value : null },
    })
  },
  fields: () => [],
}

/** 回归通道参数：标准差倍数。 */
type RegressionChannelParams = { sigma: number }

/** 解析回归倍数；必须是正有限数。 */
const REGRESSION_CHANNEL_PARAMS: TypedParamsCodec<RegressionChannelParams> = {
  defaults: () => ({ sigma: 2 }),
  parse: (raw) => {
    const value = raw.sigma
    if (value === undefined) return { sigma: 2 }
    if (typeof value === 'number' && Number.isFinite(value) && value > 0) return { sigma: value }
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, 'Regression sigma must be a positive finite number.', {
      details: { value: typeof value === 'number' ? value : null },
    })
  },
  fields: () => [],
}

/** 平行通道：三输入锚点物化为两条平行线 + 填充带。 */
export class ParallelChannelType extends BaseDrawingType {
  readonly kind = 'parallel-channel' as const
  readonly label = '平行通道'
  readonly group = 'channels'

  protected override paramsCodec(): TypedParamsCodec<ParallelChannelParams> {
    return PARALLEL_CHANNEL_PARAMS
  }

  override styleSpec() {
    return defaultStyleSpec({ fill: true })
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3, 4, (anchors, createAnchorId) => {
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
    })
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['base', 'opposite', 'median', 'inside']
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

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 4) return null
    const [p1, p2, p3, p4] = points as [Point, Point, Point, Point]
    const params = PARALLEL_CHANNEL_PARAMS.parse(drawing.params)
    return {
      areas: [{ points: [p1, p2, p4, p3], role: 'fill', labelTarget: 'inside' }],
      segments: [
        { a: p1, b: p2, labelTarget: 'base', extend: params.extend },
        { a: p3, b: p4, labelTarget: 'opposite', extend: params.extend },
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

  override styleSpec() {
    return defaultStyleSpec({ fill: true })
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3, 4, (anchors, createAnchorId) => {
      const [first, second, third] = anchors
      if (!first || !second || !third) return [...anchors]
      const timeOf = (a: PersistedDrawingAnchor): number => Number(a.time)
      return [
        first,
        second,
        { id: createAnchorId(), type: 'point', time: timeOf(first), price: third.price ?? 0 },
        { id: createAnchorId(), type: 'point', time: timeOf(second), price: third.price ?? 0 },
      ]
    })
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['base', 'opposite', 'inside']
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

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 4) return null
    const [p1, p2, h1, h2] = points as [Point, Point, Point, Point]
    return {
      areas: [{ points: [p1, p2, h2, h1], role: 'fill', labelTarget: 'inside' }],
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

  override styleSpec() {
    return defaultStyleSpec({ fill: true })
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3, 4, (anchors, createAnchorId) => {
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
    })
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['base', 'opposite', 'inside']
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

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 4) return null
    const [a0, a1, a2, a3] = points as [Point, Point, Point, Point]
    return {
      areas: [{ points: [a0, a1, a2, a3], role: 'fill', labelTarget: 'inside' }],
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
  override readonly clampAnchorToDataEnd = true
  override readonly clampBodyToDataEnd = true

  protected override paramsCodec(): TypedParamsCodec<RegressionChannelParams> {
    return REGRESSION_CHANNEL_PARAMS
  }

  override styleSpec() {
    return defaultStyleSpec({ fill: true })
  }

  /** 两个锚点只框时间范围；价格由回归拟合决定，手柄只允许水平移动。 */
  override anchorSpec(): AnchorSpec {
    return identityAnchorSpec([pointSlot('start', 'x'), pointSlot('end', 'x')])
  }

  override labelTargets(): readonly DrawingLabelTarget[] {
    return ['median', 'upper', 'lower', 'inside']
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const [first, second] = drawing.anchors
    if (!first || !second) return null
    const data = projection.seriesData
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
    const { sigma } = REGRESSION_CHANNEL_PARAMS.parse(drawing.params)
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
    const middleA = { x: projection.xOf(start.index), y: projection.yOf(start.price) }
    const middleB = { x: projection.xOf(end.index), y: projection.yOf(end.price) }
    const upperA = { x: projection.xOf(upperStart.index), y: projection.yOf(upperStart.price) }
    const upperB = { x: projection.xOf(upperEnd.index), y: projection.yOf(upperEnd.price) }
    const lowerA = { x: projection.xOf(lowerStart.index), y: projection.yOf(lowerStart.price) }
    const lowerB = { x: projection.xOf(lowerEnd.index), y: projection.yOf(lowerEnd.price) }
    if (isDegenerate(middleA, middleB)) return null
    const leftAnchorIndex = leftFirst ? 0 : 1
    const rightAnchorIndex = leftFirst ? 1 : 0
    return {
      areas: [{ points: [upperA, upperB, lowerB, lowerA], role: 'fill', labelTarget: 'inside' }],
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
