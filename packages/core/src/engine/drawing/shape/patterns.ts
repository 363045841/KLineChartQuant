/**
 * 形态族形状：艾略特波浪、XABCD/ABCD、头肩与命名谐波形态。
 *
 * 所有形态共用同一条折线几何：固定顶点数、顶点标签、可选的腿比例与填充三角，
 * 头肩额外绘制一条裁到首尾腿的虚线颈线。谐波形态在比例规则上做校验并按结果着色。
 */

import type { Point } from '@/foundation/geometry/index.js'
import { DRAWING_VALIDATION_COLORS } from '@/foundation/tokens/index.js'
import { segmentIntersection } from '../geometry/impl/segmentIntersection.js'
import type { ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  isDegenerate,
  isPointAnchor,
  pointAnchorSpec,
  projectPoints,
} from './base.js'
import type {
  AnchorSpec,
  DrawingGroupId,
  DrawingProjection,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
} from './types.js'

/** 一条腿的斐波那契比例区间。 */
type RatioBand = { readonly min: number; readonly max: number }

/** 谐波形态的四条定义比例。 */
type HarmonicRanges = {
  readonly ab: RatioBand
  readonly bc: RatioBand
  readonly cd: RatioBand
  readonly ad: RatioBand
}

/** 形态公共基类：固定顶点折线 + 可选填充、比例、颈线与谐波校验。 */
abstract class PatternType extends BaseDrawingType {
  readonly group: DrawingGroupId = 'patterns'

  /** 形态填充是背景，鼠标按在其中穿透平移。 */
  override readonly fillHit = 'background'

  /** 每个顶点的标签；空字符串表示不显示。长度即顶点数。 */
  abstract vertexLabels(): readonly string[]
  /** 是否显示相邻腿比例。 */
  protected showRatios(): boolean {
    return false
  }
  /** 需要填充的顶点三元组。 */
  protected fillTriangles(): ReadonlyArray<readonly [number, number, number]> {
    return []
  }
  /** 颈线两端顶点下标；null 表示没有颈线。 */
  protected necklineIndices(): readonly [number, number] | null {
    return null
  }
  /** 谐波形态名称；null 表示普通形态。 */
  protected patternName(): string | null {
    return null
  }
  /** 第 i 个顶点处的比例是否在形态区间内；null 表示该处没有规则。 */
  protected ratioOk(_anchors: ResolvedDrawingObject['anchors'], _index: number): boolean | null {
    return null
  }
  /** 所有定义比例是否满足；null 表示不是需要校验的谐波形态。 */
  protected patternValid(_anchors: ResolvedDrawingObject['anchors']): boolean | null {
    return null
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(this.vertexLabels().length)
  }

  override styleSpec() {
    return defaultStyleSpec({ fill: this.fillTriangles().length > 0 })
  }

  /** 相邻腿比例：|leg(i-1,i)| / |leg(i-2,i-1)|，按价格空间计算。 */
  protected ratioAt(anchors: ResolvedDrawingObject['anchors'], index: number): number | null {
    const a = anchors[index - 2]
    const b = anchors[index - 1]
    const c = anchors[index]
    if (!a || !b || !c || !isPointAnchor(a) || !isPointAnchor(b) || !isPointAnchor(c)) return null
    const previous = Math.abs(b.price - a.price)
    return previous < 1e-9 ? null : Math.abs(c.price - b.price) / previous
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 2) return null
    const segments: ShapeSegment[] = []
    for (let index = 1; index < points.length; index += 1) {
      const segment = {
        a: points[index - 1]!,
        b: points[index]!,
      }
      if (!isDegenerate(segment.a, segment.b)) segments.push(segment)
    }

    const areas = this.fillTriangles()
      .map(([a, b, c]) => {
        const pa = points[a]
        const pb = points[b]
        const pc = points[c]
        return pa && pb && pc ? { points: [pa, pb, pc] } : null
      })
      .filter((area): area is { points: Point[] } => area !== null)

    const texts = this.vertexTexts(points)
    if (this.showRatios()) texts.push(...this.ratioTexts(drawing, points))

    const neckline = this.necklineIndices()
    if (neckline) {
      const a = points[neckline[0]]
      const b = points[neckline[1]]
      if (a && b) {
        const left = segmentIntersection(a, b, points[0]!, points[1]!) ?? a
        const right =
          segmentIntersection(a, b, points[points.length - 2]!, points[points.length - 1]!) ?? b
        if (!isDegenerate(left, right)) {
          segments.push({ a: left, b: right, dashed: true })
        }
      }
    }

    const name = this.patternName()
    if (name) {
      const valid = this.patternValid(drawing.anchors)
      const last = points[points.length - 1]!
      const previous = points[points.length - 2]
      const above = previous ? last.y <= previous.y : false
      texts.push({
        value: `${name} ${valid ? '✓' : '✗'}`,
        point: { x: last.x, y: above ? last.y - 22 : last.y + 22 },
        align: 'center',
        baseline: above ? 'bottom' : 'top',
        style: {
          textColor: valid ? DRAWING_VALIDATION_COLORS.valid : DRAWING_VALIDATION_COLORS.invalid,
        },
      })
    }

    return {
      segments,
      ...(areas.length === 0 ? {} : { areas }),
      ...(texts.length === 0 ? {} : { texts }),
    }
  }

  /** 顶点标签：局部峰在上、局部谷在下，与 Vela 的摆放一致。 */
  private vertexTexts(points: readonly Point[]): ShapeText[] {
    const labels = this.vertexLabels()
    const texts: ShapeText[] = []
    points.forEach((point, index) => {
      const label = labels[index]
      if (!label) return
      const previousY = points[index - 1]?.y ?? point.y
      const nextY = points[index + 1]?.y ?? point.y
      const above = point.y <= (previousY + nextY) / 2
      texts.push({
        value: label,
        point: { x: point.x, y: above ? point.y - 7 : point.y + 7 },
        align: 'center',
        baseline: above ? 'bottom' : 'top',
      })
    })
    return texts
  }

  /** 腿比例文字：贴在每条腿中点右侧，按谐波校验结果着色。 */
  private ratioTexts(drawing: ResolvedDrawingObject, points: readonly Point[]): ShapeText[] {
    const texts: ShapeText[] = []
    for (let index = 2; index < points.length; index += 1) {
      const value = this.ratioAt(drawing.anchors, index)
      if (value === null) continue
      const a = points[index - 1]!
      const b = points[index]!
      const ok = this.ratioOk(drawing.anchors, index)
      texts.push({
        value: value.toFixed(3),
        point: {
          x: (a.x + b.x) / 2 + 6,
          y: (a.y + b.y) / 2,
        },
        align: 'left',
        baseline: 'middle',
        ...(ok === null
          ? {}
          : {
              style: {
                textColor: ok ? DRAWING_VALIDATION_COLORS.valid : DRAWING_VALIDATION_COLORS.invalid,
              },
            }),
      })
    }
    return texts
  }
}

/** 谐波形态基类：五顶点 XABCD 的四段比例区间校验。 */
abstract class HarmonicPatternType extends PatternType {
  override readonly group = 'harmonics'

  protected abstract ranges(): HarmonicRanges
  protected abstract override patternName(): string

  override vertexLabels(): readonly string[] {
    return ['X', 'A', 'B', 'C', 'D']
  }

  protected override showRatios(): boolean {
    return true
  }

  protected override fillTriangles(): ReadonlyArray<readonly [number, number, number]> {
    return [
      [0, 1, 2],
      [2, 3, 4],
    ]
  }

  /** 一条命名腿的绝对价格比例；退化腿返回 null。 */
  protected legValue(
    anchors: ResolvedDrawingObject['anchors'],
    name: 'ab' | 'bc' | 'cd' | 'ad',
  ): number | null {
    const [x, a, b, c, d] = anchors
    if (
      !x ||
      !a ||
      !b ||
      !c ||
      !d ||
      !isPointAnchor(x) ||
      !isPointAnchor(a) ||
      !isPointAnchor(b) ||
      !isPointAnchor(c) ||
      !isPointAnchor(d)
    )
      return null
    const leg = (p: { price: number }, q: { price: number }): number => Math.abs(q.price - p.price)
    const xa = leg(x, a)
    const ab = leg(a, b)
    const bc = leg(b, c)
    if (name === 'ab') return xa < 1e-9 ? null : ab / xa
    if (name === 'bc') return ab < 1e-9 ? null : bc / ab
    if (name === 'cd') return bc < 1e-9 ? null : leg(c, d) / bc
    return xa < 1e-9 ? null : leg(a, d) / xa
  }

  protected inBand(value: number | null, band: RatioBand): boolean {
    return value !== null && value >= band.min && value <= band.max
  }

  protected override ratioOk(
    anchors: ResolvedDrawingObject['anchors'],
    index: number,
  ): boolean | null {
    const ranges = this.ranges()
    if (index === 2) return this.inBand(this.legValue(anchors, 'ab'), ranges.ab)
    if (index === 3) return this.inBand(this.legValue(anchors, 'bc'), ranges.bc)
    if (index === 4) return this.inBand(this.legValue(anchors, 'cd'), ranges.cd)
    return null
  }

  protected override patternValid(anchors: ResolvedDrawingObject['anchors']): boolean | null {
    if (anchors.length < 5) return null
    const ranges = this.ranges()
    return (
      this.inBand(this.legValue(anchors, 'ab'), ranges.ab) &&
      this.inBand(this.legValue(anchors, 'bc'), ranges.bc) &&
      this.inBand(this.legValue(anchors, 'cd'), ranges.cd) &&
      this.inBand(this.legValue(anchors, 'ad'), ranges.ad)
    )
  }
}

/** 艾略特推动浪：6 点 5 浪折线，标 0–5。 */
export class ElliottImpulseType extends PatternType {
  readonly kind = 'elliott-impulse' as const
  readonly label = '艾略特推动浪'
  override readonly group = 'elliott'
  override vertexLabels(): readonly string[] {
    return ['0', '1', '2', '3', '4', '5']
  }
}

/** 艾略特调整浪：4 点 3 浪折线，标 0、A–C。 */
export class ElliottCorrectionType extends PatternType {
  readonly kind = 'elliott-correction' as const
  readonly label = '艾略特调整浪'
  override readonly group = 'elliott'
  override vertexLabels(): readonly string[] {
    return ['0', 'A', 'B', 'C']
  }
}

/** XABCD 形态：5 点折线 + 两块填充 + 腿比例。 */
export class XabcdType extends PatternType {
  readonly kind = 'xabcd' as const
  readonly label = 'XABCD 形态'
  override vertexLabels(): readonly string[] {
    return ['X', 'A', 'B', 'C', 'D']
  }
  protected override showRatios(): boolean {
    return true
  }
  protected override fillTriangles(): ReadonlyArray<readonly [number, number, number]> {
    return [
      [0, 1, 2],
      [2, 3, 4],
    ]
  }
}

/** ABCD 形态：4 点折线 + 腿比例。 */
export class AbcdType extends PatternType {
  readonly kind = 'abcd' as const
  readonly label = 'ABCD 形态'
  override vertexLabels(): readonly string[] {
    return ['A', 'B', 'C', 'D']
  }
  protected override showRatios(): boolean {
    return true
  }
}

/** 头肩形态：7 点折线，三个峰标注，两谷之间画虚线颈线。 */
export class HeadShouldersType extends PatternType {
  readonly kind = 'head-shoulders' as const
  readonly label = '头肩形态'
  override vertexLabels(): readonly string[] {
    return ['', 'LS', '', 'H', '', 'RS', '']
  }
  protected override necklineIndices(): readonly [number, number] {
    return [2, 4]
  }
}

/** Gartley：AB≈0.618 XA，CD 1.13–1.618 BC，完成位 AD≈0.786 XA。 */
export class GartleyType extends HarmonicPatternType {
  readonly kind = 'gartley' as const
  readonly label = '加特利形态'
  protected override patternName(): string {
    return 'Gartley'
  }
  protected ranges(): HarmonicRanges {
    return {
      ab: { min: 0.55, max: 0.68 },
      bc: { min: 0.382, max: 0.886 },
      cd: { min: 1.13, max: 1.618 },
      ad: { min: 0.74, max: 0.83 },
    }
  }
}

/** Bat：AB 0.382–0.5 XA，完成位 AD≈0.886 XA。 */
export class BatType extends HarmonicPatternType {
  readonly kind = 'bat' as const
  readonly label = '蝙蝠形态'
  protected override patternName(): string {
    return 'Bat'
  }
  protected ranges(): HarmonicRanges {
    return {
      ab: { min: 0.382, max: 0.5 },
      bc: { min: 0.382, max: 0.886 },
      cd: { min: 1.618, max: 2.618 },
      ad: { min: 0.84, max: 0.92 },
    }
  }
}

/** Butterfly：AB≈0.786 XA，完成位 AD 1.272–1.618 XA。 */
export class ButterflyType extends HarmonicPatternType {
  readonly kind = 'butterfly' as const
  readonly label = '蝴蝶形态'
  protected override patternName(): string {
    return 'Butterfly'
  }
  protected ranges(): HarmonicRanges {
    return {
      ab: { min: 0.74, max: 0.83 },
      bc: { min: 0.382, max: 0.886 },
      cd: { min: 1.618, max: 2.618 },
      ad: { min: 1.272, max: 1.618 },
    }
  }
}

/** Crab：AB 0.382–0.618 XA，完成位 AD≈1.618 XA。 */
export class CrabType extends HarmonicPatternType {
  readonly kind = 'crab' as const
  readonly label = '螃蟹形态'
  protected override patternName(): string {
    return 'Crab'
  }
  protected ranges(): HarmonicRanges {
    return {
      ab: { min: 0.382, max: 0.618 },
      bc: { min: 0.382, max: 0.886 },
      cd: { min: 2.618, max: 3.618 },
      ad: { min: 1.55, max: 1.69 },
    }
  }
}

/** Shark：AB 0.382–0.618 XA，BC 1.13–1.618 AB。 */
export class SharkType extends HarmonicPatternType {
  readonly kind = 'shark' as const
  readonly label = '鲨鱼形态'
  protected override patternName(): string {
    return 'Shark'
  }
  protected ranges(): HarmonicRanges {
    return {
      ab: { min: 0.382, max: 0.618 },
      bc: { min: 1.13, max: 1.618 },
      cd: { min: 1.618, max: 2.24 },
      ad: { min: 0.886, max: 1.13 },
    }
  }
}

/** Cypher：AB 0.382–0.618 XA，C 与 D 分别对 XA / XC 校验。 */
export class CypherType extends HarmonicPatternType {
  readonly kind = 'cypher' as const
  readonly label = '赛福形态'

  private static readonly XC_OVER_XA: RatioBand = { min: 1.272, max: 1.414 }
  private static readonly CD_OVER_XC: RatioBand = { min: 0.74, max: 0.83 }

  protected override patternName(): string {
    return 'Cypher'
  }

  protected ranges(): HarmonicRanges {
    return {
      ab: { min: 0.382, max: 0.618 },
      bc: { min: 0, max: Infinity },
      cd: { min: 0, max: Infinity },
      ad: { min: 0, max: Infinity },
    }
  }

  /** XC/XA：C 是 XA 腿越过 A 后的投影。 */
  private xcOverXa(anchors: ResolvedDrawingObject['anchors']): number | null {
    const [x, a, , c] = anchors
    if (!x || !a || !c || !isPointAnchor(x) || !isPointAnchor(a) || !isPointAnchor(c)) return null
    const xa = Math.abs(a.price - x.price)
    return xa < 1e-9 ? null : Math.abs(c.price - x.price) / xa
  }

  /** CD/XC：D 是 XC 连线的回撤。 */
  private cdOverXc(anchors: ResolvedDrawingObject['anchors']): number | null {
    const [x, , , c, d] = anchors
    if (!x || !c || !d || !isPointAnchor(x) || !isPointAnchor(c) || !isPointAnchor(d)) return null
    const xc = Math.abs(c.price - x.price)
    return xc < 1e-9 ? null : Math.abs(d.price - c.price) / xc
  }

  protected override ratioOk(
    anchors: ResolvedDrawingObject['anchors'],
    index: number,
  ): boolean | null {
    if (index === 2) return this.inBand(this.legValue(anchors, 'ab'), this.ranges().ab)
    return null
  }

  protected override patternValid(anchors: ResolvedDrawingObject['anchors']): boolean | null {
    if (anchors.length < 5) return null
    return (
      this.inBand(this.legValue(anchors, 'ab'), this.ranges().ab) &&
      this.inBand(this.xcOverXa(anchors), CypherType.XC_OVER_XA) &&
      this.inBand(this.cdOverXc(anchors), CypherType.CD_OVER_XC)
    )
  }
}
