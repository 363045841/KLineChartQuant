/**
 * 江恩族形状：江恩箱、江恩扇与江恩方。
 *
 * 三个工具共享「两个对角锚点 + 可编辑档位」模型；档位颜色、启用状态与标签
 * 由形状参数声明，几何只消费解析后的档位表。
 */

import type { Point } from '@/foundation/geometry/index.js'
import { DRAWING_LEVEL_COLORS, DRAWING_LEVEL_PALETTE } from '@/foundation/tokens/index.js'
import { anchorExtent } from '../geometry/impl/drawingExtent.js'
import { quarterEllipseOutline } from '../geometry/impl/outline.js'
import type { PointDrawingAnchor, ResolvedDrawingObject } from '../types.js'
import { BaseDrawingType, isPointAnchor, pointAnchorSpec, projectPoints } from './base.js'
import { levelPrice, projectIndexAtRatio, projectPriceY } from './levelGeometry.js'
import { createLevelListCodec, type DrawingLevel, type LevelListParams, level } from './levels.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  TypedParamsCodec,
} from './types.js'

/** 默认江恩档位：比例 + 稳定颜色，顺序与调色板一致。 */
const GANN_BOX_LEVELS: readonly DrawingLevel[] = [
  level(0, DRAWING_LEVEL_PALETTE[0]!, '0'),
  level(0.25, DRAWING_LEVEL_PALETTE[1]!, '0.25'),
  level(0.382, DRAWING_LEVEL_PALETTE[2]!, '0.382'),
  level(0.5, DRAWING_LEVEL_PALETTE[3]!, '0.5'),
  level(0.618, DRAWING_LEVEL_PALETTE[5]!, '0.618'),
  level(0.75, DRAWING_LEVEL_PALETTE[6]!, '0.75'),
  level(1, DRAWING_LEVEL_PALETTE[4]!, '1'),
]

const GANN_FAN_LEVELS: readonly DrawingLevel[] = [
  level(0.125, DRAWING_LEVEL_COLORS.red, '1/8'),
  level(0.25, DRAWING_LEVEL_COLORS.orange, '1/4'),
  level(1 / 3, DRAWING_LEVEL_COLORS.amber, '1/3'),
  level(0.5, DRAWING_LEVEL_COLORS.green, '1/2'),
  level(1, DRAWING_LEVEL_COLORS.unity, '1/1'),
  level(2, DRAWING_LEVEL_COLORS.teal, '2/1'),
  level(3, DRAWING_LEVEL_COLORS.blue, '3/1'),
  level(4, DRAWING_LEVEL_COLORS.aqua, '4/1'),
  level(8, DRAWING_LEVEL_COLORS.purple, '8/1'),
]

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

const GANN_FAN_PARAMS = createLevelListCodec({
  kind: 'gann-fan',
  defaults: GANN_FAN_LEVELS,
})
const GANN_BOX_PARAMS = createLevelListCodec({
  kind: 'gann-box',
  defaults: GANN_BOX_LEVELS,
})
const GANN_SQUARE_PARAMS = createLevelListCodec({
  kind: 'gann-square',
  defaults: GANN_BOX_LEVELS,
})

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

/** 已解析到当前帧的点锚点：保留逻辑索引，供网格插值使用。 */
type ResolvedPointAnchor = PointDrawingAnchor & { readonly index: number }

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

/**
 * 江恩箱/方共用的价格-时间网格：价格档位横跨框宽，时间档位纵跨框高。
 *
 * @param levels 已解析档位
 * @param first 起点锚点
 * @param second 对角锚点
 * @param box 屏幕框
 * @param projection 当前帧投影
 * @returns 网格线段与价格标签
 */
function gannGrid(
  levels: readonly DrawingLevel[],
  first: ResolvedPointAnchor,
  second: ResolvedPointAnchor,
  box: {
    readonly left: number
    readonly right: number
    readonly top: number
    readonly bottom: number
  },
  projection: DrawingProjection,
): { segments: ShapeSegment[]; texts: ShapeText[] } {
  const segments: ShapeSegment[] = []
  const texts: ShapeText[] = []
  for (const level of levels) {
    if (!level.enabled) continue
    // 江恩档位按价格差定义（1×1 射线穿过第二锚点），在对数轴上也保持线性口径；
    // 显式传 'price'，不跟随 Pane 的刻度类型，避免同一个工具在两套轴下给不同档位。
    const y = projectPriceY(
      projection,
      levelPrice(first.price, first.price, second.price, level.ratio, 'price'),
    )
    if (y !== null) {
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
    const x = projectIndexAtRatio(projection, first.index, second.index, level.ratio)
    if (x !== null) {
      segments.push({
        a: { x, y: box.top },
        b: { x, y: box.bottom },
        style: { stroke: level.color },
      })
    }
  }
  return { segments, texts }
}

/**
 * 江恩箱/方共用的几何前提：屏幕框、两个对角点锚点与档位网格。
 *
 * @param drawing 已解析图元
 * @param projection 当前帧投影
 * @param params 该形状的档位 codec
 * @returns 框、档位与网格；锚点或框不可投影时返回 null
 */
function gannFrame(
  drawing: ResolvedDrawingObject,
  projection: DrawingProjection,
  params: TypedParamsCodec<LevelListParams>,
): {
  box: NonNullable<ReturnType<typeof projectedBox>>
  levels: readonly DrawingLevel[]
  segments: ShapeSegment[]
  texts: ShapeText[]
} | null {
  const box = projectedBox(drawing, projection)
  const [first, second] = drawing.anchors
  if (!box || !first || !second || !isPointAnchor(first) || !isPointAnchor(second)) return null
  const levels = params.parse(drawing.params).levels
  const { segments, texts } = gannGrid(levels, first, second, box, projection)
  return { box, levels, segments, texts }
}

/** 江恩扇：从第一点发出按价格差缩放的射线，向右无限延伸。 */
export class GannFanType extends BaseDrawingType {
  readonly kind = 'gann-fan' as const
  readonly label = '江恩扇'
  readonly group = 'gann'

  protected override paramsCodec(): TypedParamsCodec<LevelListParams> {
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
    const y0 = projectPriceY(projection, first.price)
    const xb = projection.xOf(second.index)
    if (!Number.isFinite(x0) || y0 === null || !Number.isFinite(xb)) return null
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []
    for (const level of GANN_FAN_PARAMS.parse(drawing.params).levels) {
      if (!level.enabled) continue
      // 扇的射线斜率由第二锚点的价格差决定，档位保持线性口径，与 Pane 刻度类型无关。
      const y = projectPriceY(
        projection,
        levelPrice(first.price, first.price, second.price, level.ratio, 'price'),
      )
      if (y === null) continue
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

  protected override paramsCodec(): TypedParamsCodec<LevelListParams> {
    return GANN_BOX_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const frame = gannFrame(drawing, projection, GANN_BOX_PARAMS)
    if (!frame) return null
    const { box, levels, segments, texts } = frame
    const diagonal = levels.find((level) => level.ratio === 1)?.color ?? DRAWING_LEVEL_COLORS.unity
    segments.push(
      {
        a: { x: box.left, y: box.top },
        b: { x: box.right, y: box.bottom },
        style: { stroke: diagonal },
      },
      {
        a: { x: box.left, y: box.bottom },
        b: { x: box.right, y: box.top },
        style: { stroke: diagonal },
      },
    )
    return { segments, texts, areas: [hitBox(box)] }
  }
}

/** 江恩方：网格 + 从起点角出发的角度扇 + 同心四分之一椭圆。 */
export class GannSquareType extends BaseDrawingType {
  readonly kind = 'gann-square' as const
  readonly label = '江恩方'
  readonly group = 'gann'

  protected override paramsCodec(): TypedParamsCodec<LevelListParams> {
    return GANN_SQUARE_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const frame = gannFrame(drawing, projection, GANN_SQUARE_PARAMS)
    if (!frame) return null
    const { box, segments, texts } = frame
    const dx = box.end.x - box.origin.x
    const dy = box.end.y - box.origin.y
    for (const fan of GANN_SQUARE_FAN) {
      const end =
        fan.x > fan.y
          ? { x: box.origin.x + dx, y: box.origin.y + (fan.y / fan.x) * dy }
          : { x: box.origin.x + (fan.x / fan.y) * dx, y: box.origin.y + dy }
      segments.push({ a: box.origin, b: end, style: { stroke: fan.color } })
      texts.push({
        value: fan.label,
        point: { x: end.x + 4, y: end.y },
        align: 'left',
        baseline: 'middle',
        style: { textColor: fan.color },
      })
    }
    const outlines = GANN_SQUARE_ARCS.map((arc) => {
      const points = quarterEllipseOutline(box.origin, dx * arc.k, dy * arc.k)
      return { points, closed: false, style: { stroke: arc.color } }
    }).filter((outline) => outline.points.length >= 2)
    return { segments, texts, outlines, areas: [hitBox(box)] }
  }
}
