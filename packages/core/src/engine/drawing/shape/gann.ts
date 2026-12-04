/**
 * 江恩族形状：江恩箱、江恩扇与江恩方。
 *
 * 三个工具共享「两个对角锚点 + 可编辑档位」模型；档位颜色、启用状态与标签
 * 由形状参数声明，几何只消费解析后的档位表。
 */

import {
  DRAWING_LEVEL_COLORS,
  DRAWING_LEVEL_PALETTE,
} from '@/foundation/tokens/index.js'
import type { Point } from '@/foundation/geometry/index.js'
import { anchorExtent } from '../geometry/impl/drawingExtent.js'
import { quarterEllipseOutline } from '../geometry/impl/outline.js'
import type { ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  invalidDrawingParams,
  isPointAnchor,
  pointAnchorSpec,
  projectPoints,
} from './base.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ParamField,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  TypedParamsCodec,
} from './types.js'

/** 一个可编辑的江恩档位。 */
export type GannLevel = {
  readonly ratio: number
  readonly color: string
  readonly enabled: boolean
  readonly label: string
}

/** 江恩形状参数：档位表。 */
type GannParams = { levels: GannLevel[] }

/** 默认江恩档位：比例 + 稳定颜色，顺序与调色板一致。 */
function levels(
  entries: ReadonlyArray<{ ratio: number; color: string; label: string }>,
): readonly GannLevel[] {
  return entries.map((entry) => ({ ...entry, enabled: true }))
}

const GANN_BOX_LEVELS = levels([
  { ratio: 0, color: DRAWING_LEVEL_PALETTE[0]!, label: '0' },
  { ratio: 0.25, color: DRAWING_LEVEL_PALETTE[1]!, label: '0.25' },
  { ratio: 0.382, color: DRAWING_LEVEL_PALETTE[2]!, label: '0.382' },
  { ratio: 0.5, color: DRAWING_LEVEL_PALETTE[3]!, label: '0.5' },
  { ratio: 0.618, color: DRAWING_LEVEL_PALETTE[5]!, label: '0.618' },
  { ratio: 0.75, color: DRAWING_LEVEL_PALETTE[6]!, label: '0.75' },
  { ratio: 1, color: DRAWING_LEVEL_PALETTE[4]!, label: '1' },
])

const GANN_FAN_LEVELS = levels([
  { ratio: 0.125, color: DRAWING_LEVEL_COLORS.red, label: '1/8' },
  { ratio: 0.25, color: DRAWING_LEVEL_COLORS.orange, label: '1/4' },
  { ratio: 1 / 3, color: DRAWING_LEVEL_COLORS.amber, label: '1/3' },
  { ratio: 0.5, color: DRAWING_LEVEL_COLORS.green, label: '1/2' },
  { ratio: 1, color: DRAWING_LEVEL_COLORS.unity, label: '1/1' },
  { ratio: 2, color: DRAWING_LEVEL_COLORS.teal, label: '2/1' },
  { ratio: 3, color: DRAWING_LEVEL_COLORS.blue, label: '3/1' },
  { ratio: 4, color: DRAWING_LEVEL_COLORS.aqua, label: '4/1' },
  { ratio: 8, color: DRAWING_LEVEL_COLORS.purple, label: '8/1' },
])

const GANN_SQUARE_FAN = [
  { label: '3x1', x: 3, y: 1, color: DRAWING_LEVEL_COLORS.red },
  { label: '2x1', x: 2, y: 1, color: DRAWING_LEVEL_COLORS.orange },
  { label: '1x1', x: 1, y: 1, color: DRAWING_LEVEL_COLORS.unity },
  { label: '1x2', x: 1, y: 2, color: DRAWING_LEVEL_COLORS.teal },
  { label: '1x3', x: 1, y: 3, color: DRAWING_LEVEL_COLORS.blue },
] as const

const GANN_SQUARE_ARCS = [
  { k: 0.25, color: DRAWING_LEVEL_COLORS.red },
  { k: 0.5, color: DRAWING_LEVEL_COLORS.orange },
  { k: 0.75, color: DRAWING_LEVEL_COLORS.green },
  { k: 1, color: DRAWING_LEVEL_COLORS.teal },
] as const

/** 解析单个档位；缺字段的旧数据直接拒绝，不静默补默认值。 */
function parseLevel(kind: string, value: unknown): GannLevel {
  if (typeof value !== 'object' || value === null) {
    invalidDrawingParams(kind, 'Gann level must be an object.')
  }
  const level = value as Record<string, unknown>
  if (typeof level.ratio !== 'number' || !Number.isFinite(level.ratio)) {
    invalidDrawingParams(kind, 'Gann level ratio must be a finite number.')
  }
  if (typeof level.color !== 'string' || level.color.length === 0) {
    invalidDrawingParams(kind, 'Gann level color must be a non-empty string.')
  }
  if (typeof level.label !== 'string') {
    invalidDrawingParams(kind, 'Gann level label must be a string.')
  }
  if (typeof level.enabled !== 'boolean') {
    invalidDrawingParams(kind, 'Gann level enabled must be a boolean.')
  }
  return {
    ratio: level.ratio,
    color: level.color,
    label: level.label,
    enabled: level.enabled,
  }
}

/** 构造江恩参数 codec；默认档位只属于当前形状。 */
function gannParamsCodec(
  kind: string,
  defaults: readonly GannLevel[],
): TypedParamsCodec<GannParams> {
  const clone = (): GannLevel[] => defaults.map((level) => ({ ...level }))
  const fields: readonly ParamField[] = [
    { key: 'levels', label: '档位', kind: 'levelList' },
  ]
  return {
    defaults: () => ({ levels: clone() }),
    parse: (raw) => {
      const value = raw.levels
      if (value === undefined) return { levels: clone() }
      if (!Array.isArray(value)) {
        invalidDrawingParams(kind, 'Gann levels must be an array.')
      }
      return { levels: value.map((level) => parseLevel(kind, level)) }
    },
    fields: () => fields,
  }
}

const GANN_FAN_PARAMS = gannParamsCodec('gann-fan', GANN_FAN_LEVELS)
const GANN_BOX_PARAMS = gannParamsCodec('gann-box', GANN_BOX_LEVELS)
const GANN_SQUARE_PARAMS = gannParamsCodec('gann-square', GANN_BOX_LEVELS)

/** 取两个对角锚点的屏幕框；任一锚点不可投影时返回 null。 */
function projectedBox(
  drawing: ResolvedDrawingObject,
  projection: DrawingProjection,
): {
  origin: Point
  end: Point
  left: number
  right: number
  top: number
  bottom: number
} | null {
  const points = projectPoints(projection, drawing.anchors.slice(0, 2))
  if (!points || points.length < 2) return null
  const [origin, end] = points as [Point, Point]
  return {
    origin,
    end,
    left: Math.min(origin.x, end.x),
    right: Math.max(origin.x, end.x),
    top: Math.min(origin.y, end.y),
    bottom: Math.max(origin.y, end.y),
  }
}

/** 框内命中区域；只参与命中，不参与绘制。 */
function hitBox(box: { left: number; top: number; right: number; bottom: number }) {
  return {
    points: [
      { x: box.left, y: box.top },
      { x: box.right, y: box.top },
      { x: box.right, y: box.bottom },
      { x: box.left, y: box.bottom },
    ],
    role: 'hit' as const,
  }
}

/** 江恩扇：从第一点发出按价格差缩放的射线，向右无限延伸。 */
export class GannFanType extends BaseDrawingType {
  readonly kind = 'gann-fan' as const
  readonly label = '江恩扇'
  readonly group = 'gann'

  protected override paramsCodec(): TypedParamsCodec<GannParams> {
    return GANN_FAN_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override extent(drawing: ResolvedDrawingObject) {
    return anchorExtent(drawing.anchors, 'right')
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const [first, second] = drawing.anchors
    if (!first || !second || !isPointAnchor(first) || !isPointAnchor(second)) return null
    const x0 = projection.xOf(first.index)
    const y0 = projection.yOf(first.price)
    const xb = projection.xOf(second.index)
    if (![x0, y0, xb].every(Number.isFinite)) return null
    const deltaPrice = second.price - first.price
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const level of GANN_FAN_PARAMS.parse(drawing.params).levels) {
      if (!level.enabled) continue
      const y = projection.yOf(first.price + deltaPrice * level.ratio)
      if (!Number.isFinite(y)) continue
      segments.push({
        a: { x: x0, y: y0 },
        b: { x: xb, y },
        extend: 'right',
        style: { stroke: level.color },
      })
      texts.push({
        value: level.label,
        point: { x: xb + 5, y },
        align: 'left',
        baseline: 'middle',
        style: { textColor: level.color },
      })
    }
    return { segments, texts }
  }
}

/** 江恩箱：价格/时间双向网格 + 两条对角线。 */
export class GannBoxType extends BaseDrawingType {
  readonly kind = 'gann-box' as const
  readonly label = '江恩箱'
  readonly group = 'gann'

  protected override paramsCodec(): TypedParamsCodec<GannParams> {
    return GANN_BOX_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const box = projectedBox(drawing, projection)
    const [first, second] = drawing.anchors
    if (!box || !first || !second || first.type !== 'point' || second.type !== 'point') return null
    const levels = GANN_BOX_PARAMS.parse(drawing.params).levels
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const level of levels) {
      if (!level.enabled) continue
      const y = projection.yOf(first.price + (second.price - first.price) * level.ratio)
      if (Number.isFinite(y)) {
        segments.push({
          a: { x: box.left, y },
          b: { x: box.right, y },
          style: { stroke: level.color },
        })
        texts.push({
          value: level.label,
          point: { x: box.left - 5, y },
          align: 'right',
          baseline: 'middle',
          style: { textColor: level.color },
        })
      }
      const x = projection.xOf(first.index + (second.index - first.index) * level.ratio)
      if (Number.isFinite(x)) {
        segments.push({
          a: { x, y: box.top },
          b: { x, y: box.bottom },
          style: { stroke: level.color },
        })
      }
    }
    const diagonal = levels.find((level) => level.ratio === 1)?.color ?? DRAWING_LEVEL_COLORS.unity
    segments.push(
      { a: { x: box.left, y: box.top }, b: { x: box.right, y: box.bottom }, style: { stroke: diagonal } },
      { a: { x: box.left, y: box.bottom }, b: { x: box.right, y: box.top }, style: { stroke: diagonal } },
    )
    return { segments, texts, areas: [hitBox(box)] }
  }
}

/** 江恩方：网格 + 从起点角出发的角度扇 + 同心四分之一椭圆。 */
export class GannSquareType extends BaseDrawingType {
  readonly kind = 'gann-square' as const
  readonly label = '江恩方'
  readonly group = 'gann'

  protected override paramsCodec(): TypedParamsCodec<GannParams> {
    return GANN_SQUARE_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const box = projectedBox(drawing, projection)
    const [first, second] = drawing.anchors
    if (!box || !first || !second || first.type !== 'point' || second.type !== 'point') return null
    const levels = GANN_SQUARE_PARAMS.parse(drawing.params).levels
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const level of levels) {
      if (!level.enabled) continue
      const y = projection.yOf(first.price + (second.price - first.price) * level.ratio)
      if (Number.isFinite(y)) {
        segments.push({
          a: { x: box.left, y },
          b: { x: box.right, y },
          style: { stroke: level.color },
        })
        texts.push({
          value: level.label,
          point: { x: box.left - 5, y },
          align: 'right',
          baseline: 'middle',
          style: { textColor: level.color },
        })
      }
      const x = projection.xOf(first.index + (second.index - first.index) * level.ratio)
      if (Number.isFinite(x)) {
        segments.push({
          a: { x, y: box.top },
          b: { x, y: box.bottom },
          style: { stroke: level.color },
        })
      }
    }
    const dx = box.end.x - box.origin.x
    const dy = box.end.y - box.origin.y
    for (const fan of GANN_SQUARE_FAN) {
      if (fan.x > fan.y) {
        const v = box.origin.y + (fan.y / fan.x) * dy
        const u = box.origin.x + dx
        segments.push({
          a: box.origin,
          b: { x: u, y: v },
          style: { stroke: fan.color },
        })
        texts.push({
          value: fan.label,
          point: { x: u + 4, y: v },
          align: 'left',
          baseline: 'middle',
          style: { textColor: fan.color },
        })
      } else {
        const u = box.origin.x + (fan.x / fan.y) * dx
        const v = box.origin.y + dy
        segments.push({
          a: box.origin,
          b: { x: u, y: v },
          style: { stroke: fan.color },
        })
        texts.push({
          value: fan.label,
          point: { x: u + 4, y: v },
          align: 'left',
          baseline: 'middle',
          style: { textColor: fan.color },
        })
      }
    }
    const outlines = GANN_SQUARE_ARCS.map((arc) => {
      const points = quarterEllipseOutline(box.origin, dx * arc.k, dy * arc.k)
      return { points, closed: false, style: { stroke: arc.color } }
    }).filter((outline) => outline.points.length >= 2)
    return { segments, texts, outlines, areas: [hitBox(box)] }
  }
}
