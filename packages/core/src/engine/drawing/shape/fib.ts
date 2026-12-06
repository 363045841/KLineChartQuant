/**
 * 斐波那契族形状：回撤、扩展与趋势扩展。
 *
 * 三者共享同一套档位模型与同一条水平档位几何：档位价格由两个价格插值，
 * 屏幕 Y 由投影计算，线横跨参与锚点的时间范围。扩展只更换默认比例，
 * 不再单独改变线的起点或向右无限延伸。
 */

import { formatPriceText } from '@/foundation/format/quoteText.js'
import { DRAWING_LEVEL_COLORS, FIB_FILL_OPACITY } from '@/foundation/tokens/index.js'
import { anchorExtent } from '../geometry/impl/drawingExtent.js'
import { fibLabelTarget } from '../geometry/impl/fibLevels.js'
import { resolveFibLabelLayout } from '../geometry/impl/labelLayout.js'
import type { DrawingLabelTarget, ResolvedDrawingObject } from '../types.js'
import { BaseDrawingType, isPointAnchor, pointAnchorSpec } from './base.js'
import { anchorXRange, levelPrice, projectPriceY } from './levelGeometry.js'
import { createLevelListCodec, type DrawingLevel, type LevelListParams, level } from './levels.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeArea,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  TypedParamsCodec,
} from './types.js'

/** 构造 Fib 参数 codec；Fib 的比例是标签身份，UI 只允许改颜色/启用/标签。 */
function fibParamsCodec(
  kind: string,
  defaults: readonly DrawingLevel[],
  options: { readonly legacyNumbers?: boolean } = {},
): TypedParamsCodec<LevelListParams> {
  return createLevelListCodec({
    kind,
    defaults,
    ratioEditable: false,
    colorForRatio: fibLevelColor,
    ...options,
  })
}

/** 统一的档位标签目标。 */
function levelTargets(
  params: Readonly<Record<string, unknown>>,
  codec: TypedParamsCodec<LevelListParams>,
): DrawingLabelTarget[] {
  return codec.parse(params).levels.map((entry) => fibLabelTarget(entry.ratio))
}

/** Fib 比例 → 颜色的唯一配色表；三个 Fib 工具都从这里按比例取默认档位。 */
const FIB_LEVELS: readonly DrawingLevel[] = [
  level(0, DRAWING_LEVEL_COLORS.red),
  level(0.236, DRAWING_LEVEL_COLORS.purple),
  level(0.382, DRAWING_LEVEL_COLORS.orange),
  level(0.5, DRAWING_LEVEL_COLORS.amber),
  level(0.618, DRAWING_LEVEL_COLORS.green),
  level(0.786, DRAWING_LEVEL_COLORS.pink),
  level(1, DRAWING_LEVEL_COLORS.unity),
  level(1.272, DRAWING_LEVEL_COLORS.teal),
  level(1.618, DRAWING_LEVEL_COLORS.blue),
  level(2.618, DRAWING_LEVEL_COLORS.aqua),
]

/**
 * 按比例从共用表取默认档位；缺失比例直接报错，避免静默漏档。
 *
 * @param ratios 该工具默认启用的比例
 * @returns 按比例表顺序排列的档位副本
 */
function fibLevels(ratios: readonly number[]): readonly DrawingLevel[] {
  const levels = FIB_LEVELS.filter((entry) => ratios.includes(entry.ratio))
  if (levels.length !== ratios.length) {
    throw new Error(`Missing Fib level colors for ratios: ${ratios.join(', ')}`)
  }
  return levels.map((entry) => ({ ...entry }))
}

/**
 * 旧 `number[]` 迁移时按比例取色；未知比例返回 undefined，由 codec 回落到调色板。
 *
 * @param ratio 旧档位比例
 * @returns 共用表里的颜色或 undefined
 */
function fibLevelColor(ratio: number): string | undefined {
  return FIB_LEVELS.find((entry) => entry.ratio === ratio)?.color
}

/** Fib 档位读数：比例小数 + 价格；三个工具共用同一格式，不再使用百分比。 */
function fibLevelText(ratio: number, price: number): string {
  return `${ratio} (${formatPriceText(price)})`
}

/**
 * 一组 Fib 水平档位线的统一构造：价格插值、y 投影、线跨锚点范围、标签位置，
 * 以及相邻档位之间的填充带（按 ratio 排序，取较高档位的颜色）。
 *
 * 档位价格在 Pane 的价格空间内插值：线性轴按价格差等差，对数轴按比例等比。
 * 非有限档位价（对数轴上基准价或摆动端点非正）直接跳过，既不画线也不进 priceRange。
 *
 * @param levels 已解析档位
 * @param basePrice 档位基准价格（两点工具取第一锚点，趋势扩展取第三锚点）
 * @param swingStart 摆动起点价格
 * @param swingEnd 摆动终点价格
 * @param range 档位线覆盖的屏幕 x 范围
 * @param projection 当前帧投影
 * @returns 线段、文字、填充带与参与价格范围的档位价格
 */
function fibLevelGeometry(
  levels: readonly DrawingLevel[],
  basePrice: number,
  swingStart: number,
  swingEnd: number,
  range: { readonly left: number; readonly right: number },
  projection: DrawingProjection,
): { segments: ShapeSegment[]; texts: ShapeText[]; areas: ShapeArea[]; prices: number[] } {
  const segments: ShapeSegment[] = []
  const texts: ShapeText[] = []
  const areas: ShapeArea[] = []
  const prices: number[] = []
  const lines: Array<{ ratio: number; color: string; y: number }> = []
  for (const entry of levels) {
    if (!entry.enabled) continue
    const price = levelPrice(basePrice, swingStart, swingEnd, entry.ratio, projection.space)
    if (!Number.isFinite(price)) continue
    const y = projectPriceY(projection, price)
    if (y === null) continue
    prices.push(price)
    lines.push({ ratio: entry.ratio, color: entry.color, y })
    segments.push({
      a: { x: range.left, y },
      b: { x: range.right, y },
      labelTarget: fibLabelTarget(entry.ratio),
      style: { stroke: entry.color },
    })
    const layout = resolveFibLabelLayout(range.left, y)
    texts.push({
      value: fibLevelText(entry.ratio, price),
      point: layout.point,
      baseline: layout.baseline,
      align: 'left',
      style: { textColor: entry.color },
    })
  }
  // 填充与档位列表顺序无关：按 ratio 升序连接相邻档位，颜色取较高档位，透明度统一。
  const sorted = [...lines].sort((left, right) => left.ratio - right.ratio)
  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1]!
    const current = sorted[index]!
    const top = Math.min(previous.y, current.y)
    const bottom = Math.max(previous.y, current.y)
    areas.push({
      points: [
        { x: range.left, y: top },
        { x: range.right, y: top },
        { x: range.right, y: bottom },
        { x: range.left, y: bottom },
      ],
      role: 'fill',
      style: { fill: current.color, fillOpacity: FIB_FILL_OPACITY },
    })
  }
  return { segments, texts, areas, prices }
}

/** 两个锚点的 Fib 基类：回撤与二点扩展共用同一份几何。 */
abstract class TwoAnchorFibShape extends BaseDrawingType {
  readonly group = 'fibonacci'
  protected abstract readonly defaultLevels: readonly DrawingLevel[]
  protected readonly migrateLegacyLevels: boolean = false
  private codec: TypedParamsCodec<LevelListParams> | null = null

  protected override paramsCodec(): TypedParamsCodec<LevelListParams> {
    this.codec ??= fibParamsCodec(this.kind, this.defaultLevels, {
      ...(this.migrateLegacyLevels ? { legacyNumbers: true } : {}),
    })
    return this.codec
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override labelTargets(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[] {
    return levelTargets(params, this.paramsCodec())
  }

  /** 档位线只覆盖锚点范围，不继承通用 `extend` 的无限延伸。 */
  override extent(drawing: ResolvedDrawingObject) {
    return anchorExtent(drawing.anchors)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const [first, second] = drawing.anchors
    if (!first || !second || !isPointAnchor(first) || !isPointAnchor(second)) return null
    const range = anchorXRange(projection, [first, second])
    if (!range) return null
    const levels = this.paramsCodec().parse(drawing.params).levels
    // 回撤/二点扩展：档位从第一锚点起算，摆动是第一锚点到第二锚点。
    const generated = fibLevelGeometry(
      levels,
      first.price,
      first.price,
      second.price,
      range,
      projection,
    )
    const prices = [first.price, second.price, ...generated.prices]
    return {
      segments: generated.segments,
      areas: generated.areas,
      texts: generated.texts,
      priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
    }
  }
}

/** 斐波那契回撤：两锚点区间上的水平档位与小数比例读数。 */
export class FibRetracementType extends TwoAnchorFibShape {
  readonly kind = 'fib-retracement' as const
  readonly label = '斐波那契回撤'
  protected readonly defaultLevels = fibLevels([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1])
  protected override readonly migrateLegacyLevels = true
}

/** 斐波那契扩展：与回撤同一套几何，只把默认比例扩展到摆动之外。 */
export class FibExtensionType extends TwoAnchorFibShape {
  readonly kind = 'fib-extension' as const
  readonly label = '斐波那契扩展'
  protected readonly defaultLevels = fibLevels([0, 0.382, 0.5, 0.618, 1, 1.272, 1.618, 2.618])
}

/** 趋势斐波那契扩展：A→B 的摆动从 C 起算，档位线覆盖三个锚点的时间范围。 */
export class FibExtensionTrendType extends BaseDrawingType {
  readonly kind = 'fib-extension-trend' as const
  readonly label = '趋势斐波那契扩展'
  readonly group = 'fibonacci'
  private static readonly LEVELS = fibLevels([0, 0.382, 0.5, 0.618, 1, 1.618, 2.618])
  private static readonly PARAMS = fibParamsCodec(
    'fib-extension-trend',
    FibExtensionTrendType.LEVELS,
  )

  protected override paramsCodec(): TypedParamsCodec<LevelListParams> {
    return FibExtensionTrendType.PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }

  override labelTargets(params: Readonly<Record<string, unknown>>): readonly DrawingLabelTarget[] {
    return levelTargets(params, this.paramsCodec())
  }

  /** 档位线只覆盖 A/B/C 的锚点范围，不继承通用 `extend` 的无限延伸。 */
  override extent(drawing: ResolvedDrawingObject) {
    return anchorExtent(drawing.anchors)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const [first, second, third] = drawing.anchors
    if (
      !first ||
      !second ||
      !third ||
      !isPointAnchor(first) ||
      !isPointAnchor(second) ||
      !isPointAnchor(third)
    )
      return null
    const range = anchorXRange(projection, [first, second, third])
    if (!range) return null
    const levels = this.paramsCodec().parse(drawing.params).levels
    // 趋势扩展：档位从第三锚点起算，摆动仍是 A→B，与 TradingView 一致。
    const generated = fibLevelGeometry(
      levels,
      third.price,
      first.price,
      second.price,
      range,
      projection,
    )
    const prices = [first.price, second.price, third.price, ...generated.prices]
    return {
      segments: generated.segments,
      areas: generated.areas,
      texts: generated.texts,
      priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
    }
  }
}
