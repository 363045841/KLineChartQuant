/**
 * 斐波那契族形状：回撤、扩展与趋势扩展。
 *
 * 三者共享同一套档位模型与同一条水平档位几何：档位价格由两个价格插值，
 * 屏幕 Y 由投影计算，线横跨参与锚点的时间范围。扩展只更换默认比例，
 * 不再单独改变线的起点或向右无限延伸。
 */

import { formatPriceText } from '@/foundation/format/quoteText.js'
import { DEFAULT_DRAWING_STROKE, DRAWING_LEVEL_PALETTE } from '@/foundation/tokens/index.js'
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
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  TypedParamsCodec,
} from './types.js'

/** 构造 Fib 参数 codec；Fib 的比例是标签身份，UI 只允许改颜色/启用/标签。 */
function fibParamsCodec(
  kind: string,
  defaults: readonly DrawingLevel[],
  options: { readonly legacyNumbers?: boolean; readonly legacyColor?: string } = {},
): TypedParamsCodec<LevelListParams> {
  return createLevelListCodec({
    kind,
    defaults,
    ratioEditable: false,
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

/** 单色回撤档位：保持既有 Fib Retracement 的单色外观。 */
function monoLevels(ratios: readonly number[]): readonly DrawingLevel[] {
  return ratios.map((ratio) => level(ratio, DEFAULT_DRAWING_STROKE))
}

/** 扩展档位：按调色板分配颜色。 */
function paletteLevels(ratios: readonly number[]): readonly DrawingLevel[] {
  return ratios.map((ratio, index) =>
    level(ratio, DRAWING_LEVEL_PALETTE[index % DRAWING_LEVEL_PALETTE.length]!),
  )
}

/**
 * 一组 Fib 水平档位线的统一构造：价格插值、y 投影、线跨锚点范围与标签位置。
 *
 * @param levels 已解析档位
 * @param basePrice 投影起点价格
 * @param move 起点到终点的价格差
 * @param range 档位线覆盖的屏幕 x 范围
 * @param projection 当前帧投影
 * @param levelText 档位读数
 * @returns 线段、文字与参与价格范围的档位价格
 */
function fibLevelGeometry(
  levels: readonly DrawingLevel[],
  basePrice: number,
  move: number,
  range: { readonly left: number; readonly right: number },
  projection: DrawingProjection,
  levelText: (ratio: number, price: number) => string,
): { segments: ShapeSegment[]; texts: ShapeText[]; prices: number[] } {
  const segments: ShapeSegment[] = []
  const texts: ShapeText[] = []
  const prices: number[] = []
  for (const entry of levels) {
    if (!entry.enabled) continue
    const price = levelPrice(basePrice, move, entry.ratio)
    const y = projectPriceY(projection, price)
    if (y === null) continue
    prices.push(price)
    segments.push({
      a: { x: range.left, y },
      b: { x: range.right, y },
      labelTarget: fibLabelTarget(entry.ratio),
      style: { stroke: entry.color },
    })
    const layout = resolveFibLabelLayout(range.right, y)
    texts.push({
      value: levelText(entry.ratio, price),
      point: layout.point,
      baseline: layout.baseline,
      align: 'left',
      style: { textColor: entry.color },
    })
  }
  return { segments, texts, prices }
}

/** 两个锚点的 Fib 基类：回撤与二点扩展共用同一份几何。 */
abstract class TwoAnchorFibShape extends BaseDrawingType {
  readonly group = 'fibonacci'
  protected abstract readonly defaultLevels: readonly DrawingLevel[]
  protected readonly showPercent: boolean = false
  protected readonly legacyColor: string | undefined = undefined
  protected readonly migrateLegacyLevels: boolean = false
  private codec: TypedParamsCodec<LevelListParams> | null = null

  protected override paramsCodec(): TypedParamsCodec<LevelListParams> {
    this.codec ??= fibParamsCodec(this.kind, this.defaultLevels, {
      ...(this.migrateLegacyLevels ? { legacyNumbers: true } : {}),
      ...(this.legacyColor === undefined ? {} : { legacyColor: this.legacyColor }),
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

  /** 档位读数：回撤写百分比，扩展写比例与价格。 */
  protected levelText(ratio: number, price: number): string {
    return this.showPercent
      ? `${(ratio * 100).toFixed(1)}%`
      : `${ratio} (${formatPriceText(price)})`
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
    const generated = fibLevelGeometry(
      levels,
      first.price,
      second.price - first.price,
      range,
      projection,
      (ratio, price) => this.levelText(ratio, price),
    )
    const prices = [first.price, second.price, ...generated.prices]
    return {
      segments: generated.segments,
      texts: generated.texts,
      priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
    }
  }
}

/** 斐波那契回撤：两锚点区间上的水平档位与百分比读数。 */
export class FibRetracementType extends TwoAnchorFibShape {
  readonly kind = 'fib-retracement' as const
  readonly label = '斐波那契回撤'
  protected readonly defaultLevels = monoLevels([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1])
  protected override readonly showPercent = true
  protected override readonly migrateLegacyLevels = true
  protected override readonly legacyColor = DEFAULT_DRAWING_STROKE
}

/** 斐波那契扩展：与回撤同一套几何，只把默认比例扩展到摆动之外。 */
export class FibExtensionType extends TwoAnchorFibShape {
  readonly kind = 'fib-extension' as const
  readonly label = '斐波那契扩展'
  protected readonly defaultLevels = paletteLevels([0, 0.382, 0.5, 0.618, 1, 1.272, 1.618, 2.618])
}

/** 趋势斐波那契扩展：A→B 的摆动从 C 起算，档位线覆盖三个锚点的时间范围。 */
export class FibExtensionTrendType extends BaseDrawingType {
  readonly kind = 'fib-extension-trend' as const
  readonly label = '趋势斐波那契扩展'
  readonly group = 'fibonacci'
  private static readonly LEVELS = paletteLevels([0, 0.382, 0.5, 0.618, 1, 1.618, 2.618])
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
    const generated = fibLevelGeometry(
      levels,
      third.price,
      second.price - first.price,
      range,
      projection,
      (ratio, price) => `${ratio} (${formatPriceText(price)})`,
    )
    const prices = [first.price, second.price, third.price, ...generated.prices]
    return {
      segments: generated.segments,
      texts: generated.texts,
      priceRange: { min: Math.min(...prices), max: Math.max(...prices) },
    }
  }
}
