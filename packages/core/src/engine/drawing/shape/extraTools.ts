/**
 * 其余内置工具：叉线、文字标注、价格行为、标记、几何与数据型图元。
 *
 * 几何按 Vela 的模型重写：叉线共用三点构造，价格行为来自蜡烛纯函数，标注共用文字盒，
 * 数据型工具读取当前序列而不是伪造静态矩形。
 */

import type { DrawingText } from '@363045841yyt/klinechart-plot-contracts'
import type { Point } from '@/foundation/geometry/index.js'
import {
  DEFAULT_DRAWING_FONT_SIZE,
  DRAWING_DIRECTION_COLORS,
  DRAWING_LEVEL_COLORS,
  withAlpha,
} from '@/foundation/tokens/index.js'
import type { DrawingHorizontalExtent, ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  identityAnchorSpec,
  pointAnchorSpec,
  pointAnchors,
  projectPoint,
  projectPoints,
} from './base.js'
import { defineParams } from './params.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeGeometry,
  ShapeSegment,
  ShapeText,
  StyleSpec,
  TypedParamsCodec,
} from './types.js'
import { extendRay } from './geometryHelpers.js'
import {
  blockState,
  gapState,
  liquidityState,
  type PriceActionBar,
} from './priceAction.js'

/** 单锚点工具的锚点索引。 */
function anchorIndex(drawing: ResolvedDrawingObject): number | null {
  const anchor = drawing.anchors[0]
  return anchor && Number.isFinite(anchor.index) ? Math.round(anchor.index) : null
}

// ── 叉线 ────────────────────────────────────────────────────────────────────

/** 叉线构造使用的时间/价格数据点；中点必须在数据空间计算，不能先投影再取中点。 */
type AnchorDataPoint = { readonly index: number; readonly price: number }

/** 两个数据点的中点。 */
function midpoint(a: AnchorDataPoint, b: AnchorDataPoint): AnchorDataPoint {
  return { index: (a.index + b.index) / 2, price: (a.price + b.price) / 2 }
}

/** 叉线公共基类：中轨、两条叉线、基线与构造线由同一组三点计算。 */
abstract class PitchforkBase extends BaseDrawingType {
  readonly group = 'pitchforks'
  abstract override readonly kind:
  | 'pitchfork'
  | 'schiff-pitchfork'
  | 'modified-schiff-pitchfork'
  | 'inside-pitchfork'
  abstract override readonly label: string

  /** 各变体的中轨起点，在 data space 计算。 */
  protected medianStart(p0: AnchorDataPoint, p1: AnchorDataPoint, _p2: AnchorDataPoint): AnchorDataPoint {
    return p0
  }

  /** 中轨终点；默认是两条叉线锚点的数据中点。 */
  protected medianEnd(p0: AnchorDataPoint, p1: AnchorDataPoint, p2: AnchorDataPoint): AnchorDataPoint {
    void p0
    return midpoint(p1, p2)
  }

  protected extraConstruction(
    _p0: Point,
    p1: Point,
    p2: Point,
    _data?: readonly [AnchorDataPoint, AnchorDataPoint, AnchorDataPoint],
    _projection?: DrawingProjection,
  ): ShapeSegment[] {
    return [{ a: p1, b: p2 }]
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(3)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 3)
    if (!anchors) return null
    const points = projectPoints(projection, anchors)
    if (!points || points.length < 3) return null
    const [p0, p1, p2] = points as [Point, Point, Point]
    const data = anchors.map((anchor) => ({ index: anchor.index, price: anchor.price })) as [
      AnchorDataPoint,
      AnchorDataPoint,
      AnchorDataPoint,
    ]
    const startData = this.medianStart(...data)
    const endData = this.medianEnd(...data)
    const medianStart = { x: projection.xOf(startData.index), y: projection.yOf(startData.price) }
    const medianEnd = { x: projection.xOf(endData.index), y: projection.yOf(endData.price) }
    const dir = medianEnd.x >= medianStart.x ? 'right' : 'left'
    const dx = medianEnd.x - medianStart.x
    const dy = medianEnd.y - medianStart.y
    const segments: ShapeSegment[] = [
      extendRay(medianStart, medianEnd, dir, projection.plotWidth, projection.paneHeight),
      extendRay(p1, { x: p1.x + dx, y: p1.y + dy }, dir, projection.plotWidth, projection.paneHeight),
      extendRay(p2, { x: p2.x + dx, y: p2.y + dy }, dir, projection.plotWidth, projection.paneHeight),
      ...this.extraConstruction(p0, p1, p2, data, projection),
    ]
    return { segments }
  }
}

class PitchforkType extends PitchforkBase {
  readonly kind = 'pitchfork' as const
  readonly label = '叉线'
}

class SchiffPitchforkType extends PitchforkBase {
  readonly kind = 'schiff-pitchfork' as const
  readonly label = '希夫叉线'
  protected override medianStart(p0: AnchorDataPoint, p1: AnchorDataPoint): AnchorDataPoint {
    return { index: p0.index, price: midpoint(p0, p1).price }
  }

  protected override extraConstruction(p0: Point, p1: Point, p2: Point): ShapeSegment[] {
    return [
      { a: p1, b: p2 },
      { a: p0, b: p1 },
    ]
  }
}

class ModifiedSchiffPitchforkType extends PitchforkBase {
  readonly kind = 'modified-schiff-pitchfork' as const
  readonly label = '改良希夫叉线'
  protected override medianStart(p0: AnchorDataPoint, p1: AnchorDataPoint): AnchorDataPoint {
    return midpoint(p0, p1)
  }

  protected override extraConstruction(p0: Point, p1: Point, p2: Point): ShapeSegment[] {
    return [
      { a: p1, b: p2 },
      { a: p0, b: p1 },
    ]
  }
}

class InsidePitchforkType extends PitchforkBase {
  readonly kind = 'inside-pitchfork' as const
  readonly label = '内叉线'

  protected override medianStart(_p0: AnchorDataPoint, p1: AnchorDataPoint, p2: AnchorDataPoint): AnchorDataPoint {
    return midpoint(p1, p2)
  }

  protected override medianEnd(p0: AnchorDataPoint, p1: AnchorDataPoint, p2: AnchorDataPoint): AnchorDataPoint {
    const modifiedBase = midpoint(p0, p1)
    const mid = midpoint(p1, p2)
    return {
      index: mid.index + (p2.index - modifiedBase.index),
      price: mid.price + (p2.price - modifiedBase.price),
    }
  }

  protected override extraConstruction(
    _p0: Point,
    p1: Point,
    p2: Point,
    data?: readonly [AnchorDataPoint, AnchorDataPoint, AnchorDataPoint],
    projection?: DrawingProjection,
  ): ShapeSegment[] {
    if (!data || !projection) return [{ a: p1, b: p2 }]
    const modifiedBase = midpoint(data[0], data[1])
    return [
      { a: p1, b: p2 },
      { a: { x: projection.xOf(modifiedBase.index), y: projection.yOf(modifiedBase.price) }, b: p2 },
      { a: _p0, b: p1 },
    ]
  }
}

// ── 文字标注 ────────────────────────────────────────────────────────────────

/** 文字尺寸：优先使用投影提供的真实测量，缺省按字号估算。 */
function textWidth(projection: DrawingProjection, value: string, size: number): number {
  return projection.measureText?.(value, size) ?? Math.max(12, value.length * size * 0.6)
}

type AnnotationKind = 'note' | 'price-label' | 'callout' | 'comment' | 'price-note' | 'signpost'
type AnnotationSpec = {
  readonly content: string | null
  readonly leader?: 'line' | 'pole'
}

/** 注释以同一个文字盒为基础，按种类声明内容与引线。 */
class AnnotationType extends BaseDrawingType {
  readonly group = 'annotations'
  override readonly textIsContent: boolean

  constructor(readonly kind: AnnotationKind, readonly label: string, private readonly spec: AnnotationSpec) {
    super()
    this.textIsContent = spec.content !== null
  }

  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ fill: true })
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(this.spec.leader ? 2 : 1)
  }

  override defaultText(): DrawingText | undefined {
    return this.spec.content === null ? undefined : {
      value: this.spec.content, align: 'center', verticalAlign: 'middle',
    }
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const { content, leader } = this.spec
    const anchors = pointAnchors(drawing, leader ? 2 : 1)
    if (!anchors) return null
    const target = projectPoint(projection, anchors[0])
    const boxPoint = leader ? projectPoint(projection, anchors[1]!) : target
    if (!target || !boxPoint) return null
    const value = content === null ? anchors[0]!.price.toFixed(2) : drawing.text?.value ?? content
    if (!leader && value.length === 0) return null
    const size = drawing.style.fontSize ?? DEFAULT_DRAWING_FONT_SIZE
    const halfWidth = (textWidth(projection, value, size) + 18) / 2
    const halfHeight = leader ? size * 0.8 : size
    return {
      areas: [{
        points: [
          { x: boxPoint.x - halfWidth, y: boxPoint.y - halfHeight },
          { x: boxPoint.x + halfWidth, y: boxPoint.y - halfHeight },
          { x: boxPoint.x + halfWidth, y: boxPoint.y + halfHeight },
          { x: boxPoint.x - halfWidth, y: boxPoint.y + halfHeight },
        ],
        role: 'fill',
      }],
      ...(leader ? { segments: [{ a: target, b: leader === 'pole' ? { x: boxPoint.x, y: boxPoint.y + halfHeight } : boxPoint }] } : {}),
      ...(value.length === 0 ? {} : { texts: [{ value, point: boxPoint, align: 'center' as const, baseline: 'middle' as const }] }),
    }
  }
}

// ── 价格行为 ────────────────────────────────────────────────────────────────

/** 价格行为公共基类：单锚点定位蜡烛，设置 codec 由子类提供。 */
abstract class CandleZoneBase extends BaseDrawingType {
  readonly group = 'priceaction'
  abstract override readonly kind: 'fair-value-gap' | 'order-block' | 'liquidity'

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(1)
  }

  override extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    const index = anchorIndex(drawing)
    return { start: index === null ? null : index - 1, end: null }
  }

  /** 区间左边界：起始蜡烛的中点。 */
  protected leftEdge(projection: DrawingProjection, bars: readonly PriceActionBar[], index: number): number {
    const previous = bars[Math.max(0, index - 1)]
    const current = bars[index]
    if (!previous || !current) return projection.xOf(index)
    return projection.xOf(index) - Math.abs(projection.xOf(index) - projection.xOf(index - 1)) / 2
  }

  /** 区间右边界：结束蜡烛的右半宽，或一直延伸到最新蜡烛。 */
  protected rightEdge(
    projection: DrawingProjection,
    bars: readonly PriceActionBar[],
    index: number | null,
  ): number {
    if (index === null) return projection.plotWidth
    const current = bars[index]
    const next = bars[Math.min(bars.length - 1, index + 1)]
    const half = current && next ? Math.abs(projection.xOf(index + 1) - projection.xOf(index)) / 2 : 3
    return projection.xOf(index) + half
  }

  protected area(
    projection: DrawingProjection,
    bars: readonly PriceActionBar[],
    state: { top: number; bottom: number; mid: number; bull: boolean },
    params: Record<string, unknown>,
    start: number,
    end: number | null,
    reversal?: { start: number; end: number | null },
  ): ShapeGeometry {
    const top = projection.yOf(state.top)
    const bottom = projection.yOf(state.bottom)
    const color = String(state.bull ? params.upColor : params.downColor)
    const base = zoneGeometry(
      this.leftEdge(projection, bars, start), this.rightEdge(projection, bars, end), top, bottom,
      end !== null && params.fade === true ? withAlpha(color, 0.3) : color,
      params.border === true, params.midline === true ? projection.yOf(state.mid) : null,
    )
    if (!reversal) return base
    const flipped = zoneGeometry(
      this.leftEdge(projection, bars, reversal.start), this.rightEdge(projection, bars, reversal.end), top, bottom,
      String(state.bull ? params.downColor : params.upColor), false, null,
    )
    return { ...base, areas: [...base.areas, ...flipped.areas] }
  }
}

/** 缺口/订单块共用的区域构造。 */
function zoneGeometry(
  left: number,
  right: number,
  top: number,
  bottom: number,
  fill: string,
  border: boolean,
  midY: number | null,
): ShapeGeometry & { areas: NonNullable<ShapeGeometry['areas']> } {
  const topY = Math.min(top, bottom)
  const bottomY = Math.max(top, bottom)
  const points = [
    { x: left, y: topY },
    { x: right, y: topY },
    { x: right, y: bottomY },
    { x: left, y: bottomY },
  ]
  const segments: ShapeSegment[] = []
  if (border) segments.push({ a: points[0]!, b: points[1]! }, { a: points[2]!, b: points[3]! })
  if (midY !== null) segments.push({ a: { x: left, y: midY }, b: { x: right, y: midY }, dashed: true })
  return {
    areas: [{ points, role: 'fill', style: { fill } }],
    ...(segments.length ? { segments } : {}),
  }
}

/** 价格行为参数与字段；`when` 条件显隐和 Vela 面板一致。 */
function zoneCodec(
  kind: 'fair-value-gap' | 'order-block' | 'liquidity',
  defaults: { up: string; down: string; extend: string },
  extendOptions: ReadonlyArray<{ value: string; label: string }>,
): TypedParamsCodec<Record<string, unknown>> {
  const common = {
    extend: { label: '延伸', kind: 'select', defaultValue: defaults.extend, options: extendOptions, group: '行为' },
    upColor: { label: '看涨颜色', kind: 'color', defaultValue: defaults.up, group: '配色' },
    downColor: { label: '看跌颜色', kind: 'color', defaultValue: defaults.down, group: '配色' },
  } as const
  if (kind === 'liquidity') return defineParams(kind, { ...common,
    side: { label: '方向', kind: 'select', defaultValue: 'high', group: '行为', options: [{ value: 'high', label: '高点' }, { value: 'low', label: '低点' }] },
  })
  const area = {
    ...common,
    midline: { label: '中线', kind: 'boolean', defaultValue: true, group: '线段' },
    border: { label: '边框', kind: 'boolean', defaultValue: kind === 'order-block', group: '线段' },
    fade: { label: '结束淡出', kind: 'boolean', defaultValue: true, group: '行为', when: [{ path: 'params.extend', in: extendOptions.filter((option) => option.value !== 'always').map((option) => option.value) }] },
  } as const
  return kind === 'fair-value-gap' ? defineParams(kind, { ...area,
    inverse: { label: '反向后延续', kind: 'boolean', defaultValue: false, group: '行为', when: [{ path: 'params.extend', in: ['filled'] }] },
  }) : defineParams(kind, { ...area,
    range: { label: '范围', kind: 'select', defaultValue: 'body', group: '行为', options: [{ value: 'body', label: '实体' }, { value: 'wick', label: '影线' }] },
    breaker: { label: '破坏块反向延续', kind: 'boolean', defaultValue: true, group: '行为', when: [{ path: 'params.extend', in: ['broken'] }] },
  })
}

const ZONE_EXTENDS = [
  { value: 'tested', label: '到测试' },
  { value: 'half', label: '到 50%' },
  { value: 'filled', label: '到回补' },
  { value: 'always', label: '一直延伸' },
] as const
const BLOCK_EXTENDS = [
  { value: 'tested', label: '到测试' },
  { value: 'half', label: '到 50%' },
  { value: 'broken', label: '到破坏' },
  { value: 'always', label: '一直延伸' },
] as const
const LIQUIDITY_EXTENDS = [
  { value: 'always', label: '一直延伸' },
  { value: 'swept', label: '到扫单' },
  { value: 'broken', label: '到突破' },
] as const

class FairValueGapType extends CandleZoneBase {
  readonly kind = 'fair-value-gap' as const
  readonly label = '公允价值缺口'
  private codec = zoneCodec('fair-value-gap', { up: `${DRAWING_DIRECTION_COLORS.up}55`, down: `${DRAWING_DIRECTION_COLORS.down}55`, extend: 'filled' }, ZONE_EXTENDS)

  protected override paramsCodec() {
    return this.codec
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const index = anchorIndex(drawing)
    const bars = projection.seriesData
    if (index === null || !bars[index]) return null
    const state = gapState(bars, index)
    if (!state) return null
    const { params } = drawing
    const end = params.extend === 'always' ? null : state[params.extend as 'tested' | 'half' | 'filled']
    const reversal = params.inverse === true && params.extend === 'filled' && state.inverted !== null
      ? { start: state.inverted, end: null } : undefined
    return this.area(projection, bars, state, params, state.index - 1, end, reversal)
  }
}

class OrderBlockType extends CandleZoneBase {
  readonly kind = 'order-block' as const
  readonly label = '订单块'
  private codec = zoneCodec('order-block', { up: `${DRAWING_DIRECTION_COLORS.up}55`, down: `${DRAWING_DIRECTION_COLORS.down}55`, extend: 'broken' }, BLOCK_EXTENDS)

  protected override paramsCodec() {
    return this.codec
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const index = anchorIndex(drawing)
    const bars = projection.seriesData
    if (index === null || !bars[index]) return null
    const { params } = drawing
    const state = blockState(bars, index, params.range === 'wick' ? 'wick' : 'body')
    if (!state) return null
    const end = params.extend === 'always' ? null : state[params.extend as 'tested' | 'half' | 'broken']
    const reversal = params.breaker === true && params.extend === 'broken' && state.broken !== null && state.retest !== null
      ? { start: state.broken, end: state.retest } : undefined
    return this.area(projection, bars, state, params, state.index, end, reversal)
  }
}

class LiquidityType extends CandleZoneBase {
  readonly kind = 'liquidity' as const
  readonly label = '流动性'
  private codec = zoneCodec('liquidity', { up: DRAWING_LEVEL_COLORS.purple, down: DRAWING_LEVEL_COLORS.purple, extend: 'always' }, LIQUIDITY_EXTENDS)

  protected override paramsCodec() {
    return this.codec
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const index = anchorIndex(drawing)
    const bars = projection.seriesData
    if (index === null || !bars[index]) return null
    const { params } = drawing
    const state = liquidityState(bars, index, params.side === 'low' ? 'low' : 'high')
    if (!state) return null
    const end = params.extend === 'always' ? null : state[params.extend as 'swept' | 'broken']
    const left = this.leftEdge(projection, bars, state.index)
    const right = this.rightEdge(projection, bars, end)
    const y = projection.yOf(state.price)
    const color = state.high ? String(params.upColor) : String(params.downColor)
    return {
      segments: [{
        a: { x: left, y },
        b: { x: right, y },
        dashed: true,
        style: { stroke: color },
      }],
    }
  }
}

// ── 箭头标记 ────────────────────────────────────────────────────────────────

/** 固定像素多边形箭头；与 Vela 的 ArrowMark 一致，不随缩放变形。 */
abstract class ArrowMarkBase extends BaseDrawingType {
  readonly group = 'shapes'
  abstract override readonly kind: 'arrow-mark-up' | 'arrow-mark-down'
  abstract override readonly label: string
  protected abstract readonly up: boolean

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(1)
  }

  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ textColor: false })
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 1)
    if (!anchors) return null
    const point = projectPoint(projection, anchors[0])
    if (!point) return null
    const direction = this.up ? -1 : 1
    const size = 10
    const points: Point[] = [
      { x: point.x, y: point.y },
      { x: point.x - size * 0.8, y: point.y - direction * size * 1.6 },
      { x: point.x, y: point.y - direction * size * 1.1 },
      { x: point.x + size * 0.8, y: point.y - direction * size * 1.6 },
    ]
    return {
      areas: [{ points, role: 'fill', style: { fill: String(drawing.style.stroke) } }],
    }
  }
}

class ArrowMarkUpType extends ArrowMarkBase {
  readonly kind = 'arrow-mark-up' as const
  readonly label = '上升箭头'
  protected readonly up = true
}

class ArrowMarkDownType extends ArrowMarkBase {
  readonly kind = 'arrow-mark-down' as const
  readonly label = '下降箭头'
  protected readonly up = false
}

// ── 标记 ────────────────────────────────────────────────────────────────────

/** 单击印章；图形本身由文字 glyph 绘制，和 Vela 的 GlyphStamp 一致。 */
abstract class StampBase extends BaseDrawingType {
  readonly group = 'stamps'

  abstract defaultGlyph(): string

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(1)
  }

  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ stroke: false, fontSize: false })
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 1)
    if (!anchors) return null
    const point = projectPoint(projection, anchors[0])
    if (!point) return null
    const size = drawing.params.size === 'small' ? 10 : drawing.params.size === 'large' ? 22 : 16
    return {
      texts: [{
        value: String(drawing.params.glyph ?? this.defaultGlyph()),
        point,
        align: 'center',
        baseline: 'middle',
        style: { fontSize: size },
      }],
    }
  }

  protected override paramsCodec(): TypedParamsCodec<Record<string, unknown>> {
    return defineParams(this.kind, {
      glyph: { label: '图标', kind: 'text', defaultValue: this.defaultGlyph(), group: '图标' },
      size: { label: '大小', kind: 'select', defaultValue: 'normal', group: '图标', options: [
        { value: 'small', label: '小' }, { value: 'normal', label: '常规' }, { value: 'large', label: '大' },
      ] },
    })
  }
}

class FlagMarkType extends StampBase {
  readonly kind = 'flag-mark' as const
  readonly label = '旗标'
  defaultGlyph() {
    return '⚑'
  }
}

class IconStampType extends StampBase {
  readonly kind = 'icon-stamp' as const
  readonly label = '图标'
  defaultGlyph() {
    return '★'
  }
}

// ── 几何 ────────────────────────────────────────────────────────────────────

/** Dedekind 镶嵌：按 Vela 的半圆与竖线构造。 */
class DedekindType extends BaseDrawingType {
  readonly kind = 'dedekind' as const
  readonly label = 'Dedekind 镶嵌'
  readonly group = 'geometry'
  private codec: TypedParamsCodec<{ maxCurvature: number }> | null = null

  protected override paramsCodec() {
    this.codec ??= defineParams(this.kind, {
      maxCurvature: { label: '最大曲率', kind: 'number', defaultValue: 24, min: 1, max: 64, step: 1, integer: true, group: '镶嵌' },
    })
    return this.codec
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 2) return null
    const [a, b] = points as [Point, Point]
    const left = Math.min(a.x, b.x)
    const right = Math.max(a.x, b.x)
    const top = Math.min(a.y, b.y)
    const bot = Math.max(a.y, b.y)
    const width = right - left
    const height = bot - top
    if (width < 1 || height < 1) return null
    const maxCurvature = drawing.params.maxCurvature as number
    const unitPx = height
    const realSpan = width / unitPx
    const segments: ShapeSegment[] = []
    const outlines = []
    for (let n = 1; n <= maxCurvature; n += 1) {
      const rPx = unitPx / n
      if (rPx < 0.75) continue
      for (let k = 0; k < n; k += 1) {
        const k2m1 = k * k - 1
        const center = n % 2 === 1 ? k2m1 % n === 0 : n % 8 === 0 && k2m1 % n === 0 && (k2m1 / n) % 2 !== 0
        if (!center) continue
        for (let t = -2; t <= Math.ceil(realSpan) + 2; t += 1) {
          const c = k / n + t
          if (c + 1 / n < 0 || c - 1 / n > realSpan) continue
          const cx = left + c * unitPx
          outlines.push({
            points: Array.from({ length: 33 }, (_, index) => {
              const angle = Math.PI - (Math.PI * index) / 32
              return { x: cx + rPx * Math.cos(angle), y: bot - rPx * Math.sin(angle) }
            }),
            closed: false,
          })
        }
      }
    }
    for (let k = Math.floor(-realSpan * 2); k <= Math.ceil(realSpan * 2); k += 1) {
      if (k % 2 === 0) continue
      const x = left + (k / 2) * unitPx
      if (x < left || x > right) continue
      segments.push({ a: { x, y: bot }, b: { x, y: top } })
    }
    return { outlines, segments }
  }
}

/** Mach 族：Huygens 圆 + 鼻点/激波线。 */
abstract class MachBase extends BaseDrawingType {
  readonly group = 'geometry'
  private codec: TypedParamsCodec<Record<string, unknown>> | null = null

  protected abstract machNumber(): number
  protected abstract defaultWaveCount(): number
  protected abstract golden(): boolean

  protected override paramsCodec(): TypedParamsCodec<Record<string, unknown>> {
    this.codec ??= defineParams(this.kind, {
      ...(!this.golden() ? { waveCount: { label: '波数', kind: 'number' as const, defaultValue: this.defaultWaveCount(), min: 1, max: 12, step: 1, integer: true, group: '构造' } } : {}),
      ...(this.machNumber() > 1 ? { mach: { label: '马赫数', kind: 'number' as const, defaultValue: this.machNumber(), min: 1.5, max: 5, step: 0.5, group: '构造' } } : {}),
      showRatios: { label: '显示比例', kind: 'boolean', defaultValue: true, group: '构造' },
    })
    return this.codec
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 2) return null
    const [a, b] = points as [Point, Point]
    const cx = (a.x + b.x) / 2
    const cy = (a.y + b.y) / 2
    const radius = Math.hypot(b.x - a.x, b.y - a.y) / 2
    if (radius < 1) return null
    let fx = b.x - a.x
    let fy = b.y - a.y
    const length = Math.hypot(fx, fy)
    if (length < 1e-9) {
      fx = 1
      fy = 0
    } else {
      fx /= length
      fy /= length
    }
    const { params } = drawing
    const count = this.golden() ? 4 : Number(params.waveCount)
    const mach = Number(params.mach ?? this.machNumber())
    const outlines = []
    const texts: ShapeText[] = []
    for (let i = 1; i <= count; i += 1) {
      const ratio = this.golden() ? [0.236, 0.382, 0.618, 1][i - 1]! : i / count
      const r = ratio * radius
      const centerX = cx + mach * (r - radius) * fx
      const centerY = cy + mach * (r - radius) * fy
      outlines.push({
        points: Array.from({ length: 49 }, (_, index) => {
          const angle = (Math.PI * 2 * index) / 48
          return { x: centerX + r * Math.cos(angle), y: centerY + r * Math.sin(angle) }
        }),
        closed: true,
        style: { stroke: DRAWING_LEVEL_COLORS.blue },
      })
      if (params.showRatios) {
        texts.push({
          value: String(Number(ratio.toFixed(3))),
          point: { x: centerX + r, y: centerY },
          align: 'left',
          baseline: 'middle',
        })
      }
    }
    const noseX = cx - mach * radius * fx
    const noseY = cy - mach * radius * fy
    const rayLength = (mach + 2) * radius
    const segments: ShapeSegment[] = []
    if (mach <= 1 + 1e-9) {
      const px = -fy
      const py = fx
      segments.push({ a: { x: noseX - px * rayLength, y: noseY - py * rayLength }, b: { x: noseX + px * rayLength, y: noseY + py * rayLength } })
    } else {
      const mu = Math.asin(1 / mach)
      for (const sign of [-1, 1]) {
        const angle = Math.atan2(fy, fx) + sign * (Math.PI / 2 - mu)
        segments.push({ a: { x: noseX, y: noseY }, b: { x: noseX + Math.cos(angle) * rayLength, y: noseY + Math.sin(angle) * rayLength } })
      }
    }
    return { outlines, segments, ...(texts.length ? { texts } : {}) }
  }
}

class SonicType extends MachBase {
  readonly kind = 'sonic' as const
  readonly label = 'Sonic'
  protected machNumber() {
    return 1
  }
  protected defaultWaveCount() {
    return 6
  }
  protected golden() {
    return false
  }
}

class SupersonicType extends MachBase {
  readonly kind = 'supersonic' as const
  readonly label = 'Supersonic'
  protected machNumber() {
    return 2
  }
  protected defaultWaveCount() {
    return 6
  }
  protected golden() {
    return false
  }
}

class GoldenSonicType extends MachBase {
  readonly kind = 'golden-sonic' as const
  readonly label = 'Golden Sonic'
  protected machNumber() {
    return 1
  }
  protected defaultWaveCount() {
    return 4
  }
  protected golden() {
    return true
  }
}

class GoldenSupersonicType extends MachBase {
  readonly kind = 'golden-supersonic' as const
  readonly label = 'Golden Supersonic'
  protected machNumber() {
    return 1.618
  }
  protected defaultWaveCount() {
    return 4
  }
  protected golden() {
    return true
  }
}

// ── 数据型 ──────────────────────────────────────────────────────────────────

/** 锚定 VWAP：从锚点开始累计成交量加权均价与 σ 带。 */
class AnchoredVwapType extends BaseDrawingType {
  readonly kind = 'anchored-vwap' as const
  readonly label = '锚定 VWAP'
  readonly group = 'measure'
  /** 锚点只保存时间；价格由数据算出，不注册价格轴标签。 */
  override readonly axisLabels: 'both' | 'price' | 'time' = 'time'
  private codec: TypedParamsCodec<Record<string, unknown>> | null = null

  protected override paramsCodec() {
    this.codec ??= defineParams(this.kind, {
      multiplier: { label: '带宽倍数', kind: 'number', defaultValue: 2, exclusiveMin: 0, group: 'VWAP' },
      midColor: { label: 'VWAP 颜色', kind: 'color', defaultValue: DRAWING_LEVEL_COLORS.unity, group: 'VWAP' },
      bandColor: { label: '带颜色', kind: 'color', defaultValue: DRAWING_LEVEL_COLORS.blue, group: 'VWAP' },
    })
    return this.codec
  }

  override anchorSpec(): AnchorSpec {
    return identityAnchorSpec([{ role: 'time', free: 'x', storage: 'vertical' }])
  }

  /** VWAP 从锚点一直画到最新数据，不能被锚点包围盒裁剪。 */
  override extent(drawing: ResolvedDrawingObject): DrawingHorizontalExtent {
    const anchor = drawing.anchors[0]
    return {
      start: anchor && Number.isFinite(anchor.index) ? anchor.index : null,
      end: null,
    }
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchor = drawing.anchors[0]
    if (!anchor || !Number.isFinite(anchor.index)) return null
    const start = Math.max(0, Math.round(anchor.index))
    const bars = projection.seriesData.slice(start)
    if (bars.length < 2) return null
    const { params } = drawing
    let vwap = 0
    let variance = 0
    let cumulativeVolume = 0
    const mid: Point[] = []
    const upper: Point[] = []
    const lower: Point[] = []
    let min = Number.POSITIVE_INFINITY
    let max = Number.NEGATIVE_INFINITY
    for (let index = 0; index < bars.length; index += 1) {
      const bar = bars[index]!
      const volume = 'volume' in bar && typeof bar.volume === 'number' ? bar.volume : 1
      if (!Number.isFinite(volume) || volume < 0 || !Number.isFinite(bar.close)) continue
      if (volume > 0) {
        const delta = bar.close - vwap
        cumulativeVolume += volume
        vwap += delta * volume / cumulativeVolume
        variance += volume * delta * (bar.close - vwap)
      }
      if (cumulativeVolume === 0) continue
      const sigma = Math.sqrt(Math.max(0, variance / cumulativeVolume))
      const x = projection.xOf(start + index)
      const upperPrice = vwap + sigma * Number(params.multiplier)
      const lowerPrice = vwap - sigma * Number(params.multiplier)
      min = Math.min(min, lowerPrice)
      max = Math.max(max, upperPrice)
      mid.push({ x, y: projection.yOf(vwap) })
      upper.push({ x, y: projection.yOf(upperPrice) })
      lower.push({ x, y: projection.yOf(lowerPrice) })
    }
    if (mid.length === 0) return null
    return {
      // 只画中轨；带宽用半透明区域表达，上轨/下轨不作为描边输出。
      outlines: [
        { points: mid, closed: false, style: { stroke: String(params.midColor) } },
      ],
      areas: [{ points: [...upper, ...lower.slice().reverse()], role: 'fill', style: { fill: withAlpha(String(params.bandColor), 0.12) } }],
      // 手柄落在数据算出的中轨起点，而不是用户指定的 Y。
      handles: [{ point: mid[0]!, anchorIndex: 0 }],
      ...(Number.isFinite(min) && Number.isFinite(max) ? { priceRange: { min, max } } : {}),
    }
  }
}

/** 固定区间成交量分布：按高低范围分桶，输出 POC/VAH/VAL 与柱状区域。 */
class FixedRangeVpType extends BaseDrawingType {
  readonly kind = 'fixed-range-vp' as const
  readonly label = '固定区间成交量分布'
  readonly group = 'measure'
  private codec: TypedParamsCodec<Record<string, unknown>> | null = null

  protected override paramsCodec() {
    this.codec ??= defineParams(this.kind, {
      rows: { label: '行数', kind: 'number', defaultValue: 24, min: 1, max: 500, step: 1, integer: true, group: '分布' },
      valueAreaPct: { label: '价值区', kind: 'number', defaultValue: 70, min: 0, max: 100, step: 1, group: '分布' },
    })
    return this.codec
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const anchors = pointAnchors(drawing, 2)
    if (!anchors) return null
    const from = Math.min(anchors[0].price, anchors[1].price)
    const to = Math.max(anchors[0].price, anchors[1].price)
    const { params } = drawing
    const rows = Math.max(1, Number(params.rows))
    const step = (to - from) / rows
    if (!Number.isFinite(step) || step <= 0) return null
    const buckets = new Array<number>(rows).fill(0)
    const start = Math.max(0, Math.ceil(Math.min(anchors[0].index, anchors[1].index)))
    const end = Math.min(projection.seriesData.length - 1, Math.floor(Math.max(anchors[0].index, anchors[1].index)))
    for (let barIndex = start; barIndex <= end; barIndex++) {
      const bar = projection.seriesData[barIndex]!
      if (bar.close < from || bar.close > to) continue
      const index = Math.min(rows - 1, Math.floor((bar.close - from) / step))
      const volume = 'volume' in bar && typeof bar.volume === 'number' ? bar.volume : 1
      buckets[index] = (buckets[index] ?? 0) + volume
    }
    const max = Math.max(...buckets)
    if (max <= 0) return null
    const total = buckets.reduce((sum, value) => sum + value, 0)
    const target = total * (Number(params.valueAreaPct) / 100)
    const poc = buckets.indexOf(max)
    let low = poc
    let high = poc
    let accumulated = buckets[poc] ?? 0
    while (accumulated < target && (low > 0 || high < rows - 1)) {
      const below = buckets[low - 1] ?? -1
      const above = buckets[high + 1] ?? -1
      if (above > below) {
        high += 1
        accumulated += above
      } else {
        low -= 1
        accumulated += below
      }
    }
    const left = Math.min(projection.xOf(anchors[0].index), projection.xOf(anchors[1].index))
    const right = Math.max(projection.xOf(anchors[0].index), projection.xOf(anchors[1].index))
    const areas = buckets.map((value, index) => ({
      points: [
        { x: left, y: projection.yOf(from + (index + 1) * step) },
        { x: left + (right - left) * (value / max), y: projection.yOf(from + (index + 1) * step) },
        { x: left + (right - left) * (value / max), y: projection.yOf(from + index * step) },
        { x: left, y: projection.yOf(from + index * step) },
      ],
      role: 'fill' as const,
      style: { fill: withAlpha(index >= low && index <= high ? DRAWING_LEVEL_COLORS.teal : DRAWING_LEVEL_COLORS.blue, 0.5) },
    }))
    return {
      areas,
      texts: [{
        value: `POC ${from + (poc + 0.5) * step}`,
        point: { x: right, y: projection.yOf(from + (poc + 0.5) * step) },
        align: 'right',
        baseline: 'middle',
      }],
    }
  }
}

/** 放大镜：框选区域，按当前序列放大绘制局部蜡烛。 */
class MagnifierType extends BaseDrawingType {
  readonly kind = 'magnifier' as const
  readonly label = '放大镜'
  readonly group = 'measure'

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(drawing: ResolvedDrawingObject, projection: DrawingProjection): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors)
    if (!points || points.length < 2) return null
    const [a, b] = points as [Point, Point]
    const left = Math.min(a.x, b.x)
    const right = Math.max(a.x, b.x)
    const top = Math.min(a.y, b.y)
    const bottom = Math.max(a.y, b.y)
    const anchors = pointAnchors(drawing, 2)
    if (!anchors) return null
    const from = Math.min(anchors[0].index, anchors[1].index)
    const to = Math.max(anchors[0].index, anchors[1].index)
    const bars = projection.seriesData.filter((_, index) => index >= from && index <= to)
    const segments: ShapeSegment[] = []
    const step = bars.length > 1 ? (right - left) / bars.length : 0
    bars.forEach((bar, index) => {
      const x = left + step * (index + 0.5)
      const openY = top + (bottom - top) * ((bar.open - bar.low) / Math.max(1e-9, bar.high - bar.low))
      const closeY = top + (bottom - top) * ((bar.close - bar.low) / Math.max(1e-9, bar.high - bar.low))
      segments.push({ a: { x, y: openY }, b: { x, y: closeY }, style: { stroke: bar.close >= bar.open ? DRAWING_DIRECTION_COLORS.up : DRAWING_DIRECTION_COLORS.down } })
    })
    return {
      areas: [{ points: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }], role: 'fill', style: { fill: withAlpha(DRAWING_LEVEL_COLORS.anchor, 0.15) } }],
      outlines: [{ points: [{ x: left, y: top }, { x: right, y: top }, { x: right, y: bottom }, { x: left, y: bottom }], closed: true }],
      segments,
    }
  }
}

/** 全部补充工具，注册表一次性加入。 */
export const EXTRA_TOOLS: ReadonlyArray<BaseDrawingType> = Object.freeze([
  new PitchforkType(),
  new SchiffPitchforkType(),
  new ModifiedSchiffPitchforkType(),
  new InsidePitchforkType(),
  new AnnotationType('note', '备注', { content: '备注' }),
  new AnnotationType('callout', '标注框', { content: '标注', leader: 'line' }),
  new AnnotationType('comment', '批注', { content: '批注', leader: 'line' }),
  new AnnotationType('price-note', '价格备注', { content: null, leader: 'line' }),
  new AnnotationType('price-label', '价格标签', { content: null }),
  new AnnotationType('signpost', '路标', { content: '路标', leader: 'pole' }),
  new FairValueGapType(),
  new OrderBlockType(),
  new LiquidityType(),
  new ArrowMarkUpType(),
  new ArrowMarkDownType(),
  new FlagMarkType(),
  new IconStampType(),
  new DedekindType(),
  new SonicType(),
  new SupersonicType(),
  new GoldenSonicType(),
  new GoldenSupersonicType(),
  new AnchoredVwapType(),
  new FixedRangeVpType(),
  new MagnifierType(),
])
