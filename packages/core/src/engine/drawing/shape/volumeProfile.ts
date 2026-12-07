/**
 * 固定区间成交量分布：纯计算与形状几何的唯一实现。
 *
 * 区间只由两个时间锚点界定；价格跨度、行网格、POC、价值区与直方图宽度全部来自数据，
 * 锚点价格不参与任何计算。分桶与价值区规则对齐 Vela 的固定区间分布实现。
 */

import {
  DRAWING_DIRECTION_COLORS,
  DRAWING_LEVEL_COLORS,
  withAlpha,
} from '@/foundation/tokens/index.js'
import type { ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  defaultStyleSpec,
  identityAnchorSpec,
} from './base.js'
import { defineParams } from './params.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeArea,
  ShapeGeometry,
  ShapeOutline,
  ShapeSegment,
  StyleSpec,
} from './types.js'

/** 一根参与分布计算的 K 线；成交量缺失时由调用方传 0。 */
export interface VolumeProfileBar {
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
  readonly volume: number
}

/** 一行价格档位：行下界与向上/向下成交量。 */
export interface VolumeProfileRow {
  price: number
  up: number
  down: number
}

/** 固定区间分布的最终结果。 */
export interface VolumeProfile {
  readonly rows: readonly VolumeProfileRow[]
  readonly rowH: number
  readonly min: number
  readonly maxTotal: number
  readonly poc: number
  readonly vaFrom: number
  readonly vaTo: number
}

/** 发展线上的一个采样点；`index` 是输入 bars 里的下标，用来换算屏幕 x。 */
export interface DevelopingPoint {
  readonly index: number
  readonly price: number
}

/** 逐根累计的 POC / 价值区上沿 / 下沿。 */
export interface DevelopingLevels {
  readonly poc: readonly DevelopingPoint[]
  readonly vaHigh: readonly DevelopingPoint[]
  readonly vaLow: readonly DevelopingPoint[]
}

/** 分布与可选发展线的完整结果。 */
export interface VolumeProfileResult {
  readonly profile: VolumeProfile
  readonly developing: DevelopingLevels | null
}

/** 把越界行号夹到有效范围；最高价正好落在最后一行的右边界。 */
function clampRow(index: number, count: number): number {
  return index < 0 ? 0 : index >= count ? count - 1 : index
}

/** 建立等高的价格行；每行记录下界与向上/向下成交量。 */
function createRows(count: number, min: number, rowH: number): VolumeProfileRow[] {
  return Array.from({ length: count }, (_, index) => ({
    price: min + index * rowH,
    up: 0,
    down: 0,
  }))
}

/** 估值规则：OHLC 任一价格落入某行，整根成交量就计入该行；方向只看收盘对开盘。 */
function accumulateBar(
  rows: VolumeProfileRow[],
  min: number,
  rowH: number,
  bar: VolumeProfileBar,
): void {
  if (!(bar.volume > 0)) return
  const side = bar.close >= bar.open ? 'up' : 'down'
  const touched = new Set<number>()
  for (const price of [bar.open, bar.high, bar.low, bar.close]) {
    touched.add(clampRow(Math.floor((price - min) / rowH), rows.length))
  }
  for (const index of touched) rows[index]![side] += bar.volume
}

/** 成交量最大的行；并列时取最低的一行。 */
function findPoc(
  rows: readonly VolumeProfileRow[],
): { poc: number; maxTotal: number } | null {
  let poc = 0
  let maxTotal = 0
  for (let index = 0; index < rows.length; index += 1) {
    const total = rows[index]!.up + rows[index]!.down
    if (total > maxTotal) {
      maxTotal = total
      poc = index
    }
  }
  return maxTotal > 0 ? { poc, maxTotal } : null
}

/**
 * 从 POC 向成交量更大的相邻行扩展价值区，直到覆盖 `valueAreaFrac`。
 *
 * 相邻行成交量相等时向下吸收，这是 Vela 固定区间分布的规则；
 * 与 session VP 的 CME 平局规则不同，两者不共用实现。
 */
function growValueArea(
  rows: readonly VolumeProfileRow[],
  poc: number,
  valueAreaFrac: number,
): { from: number; to: number } {
  let total = 0
  let maxTotal = 0
  for (const row of rows) {
    const rowTotal = row.up + row.down
    total += rowTotal
    if (rowTotal > maxTotal) maxTotal = rowTotal
  }
  const target = total * valueAreaFrac
  let from = poc
  let to = poc
  let accumulated = maxTotal
  while (accumulated < target && (from > 0 || to < rows.length - 1)) {
    const below = from > 0 ? rows[from - 1]!.up + rows[from - 1]!.down : -1
    const above = to < rows.length - 1 ? rows[to + 1]!.up + rows[to + 1]!.down : -1
    if (above > below) {
      to += 1
      accumulated += above
    } else {
      from -= 1
      accumulated += below
    }
  }
  return { from, to }
}

/** 价值区最高行的上边界价格。 */
export function valueAreaHigh(profile: VolumeProfile): number {
  return profile.rows[profile.vaTo]!.price + profile.rowH
}

/** 价值区最低行的下边界价格。 */
export function valueAreaLow(profile: VolumeProfile): number {
  return profile.rows[profile.vaFrom]!.price
}

/** POC 行的中心价格。 */
export function pointOfControl(profile: VolumeProfile): number {
  return profile.rows[profile.poc]!.price + profile.rowH / 2
}

/**
 * 在最终网格上逐根累计，记录 POC 与价值区边界的演化。
 *
 * 网格必须先由整段区间确定，否则每根 K 线都换一套价格区间，发展线没有可比性。
 */
function buildDeveloping(
  bars: readonly VolumeProfileBar[],
  min: number,
  rowH: number,
  count: number,
  valueAreaFrac: number,
): DevelopingLevels {
  const rows = createRows(count, min, rowH)
  const poc: DevelopingPoint[] = []
  const vaHigh: DevelopingPoint[] = []
  const vaLow: DevelopingPoint[] = []
  bars.forEach((bar, index) => {
    accumulateBar(rows, min, rowH, bar)
    const info = findPoc(rows)
    if (!info) return
    const { from, to } = growValueArea(rows, info.poc, valueAreaFrac)
    poc.push({ index, price: rows[info.poc]!.price + rowH / 2 })
    vaHigh.push({ index, price: rows[to]!.price + rowH })
    vaLow.push({ index, price: rows[from]!.price })
  })
  return { poc, vaHigh, vaLow }
}

/**
 * 计算固定区间分布。
 *
 * @param bars 区间内按时间排列的 K 线
 * @param rowCount 行数；价格跨度为零时退化为一行
 * @param valueAreaFrac 价值区占总量比例（0..1）
 * @param developing 是否额外输出逐根累计的 POC / VA 轨迹
 * @returns 分布结果；区间内没有成交量时返回 null
 */
export function computeVolumeProfile(
  bars: readonly VolumeProfileBar[],
  rowCount: number,
  valueAreaFrac: number,
  developing: boolean,
): VolumeProfileResult | null {
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const bar of bars) {
    if (!(bar.volume > 0)) continue
    if (bar.low < min) min = bar.low
    if (bar.high > max) max = bar.high
  }
  if (!Number.isFinite(min)) return null

  const count = max > min ? Math.max(1, Math.round(rowCount)) : 1
  const rowH = max > min ? (max - min) / count : 1
  const rows = createRows(count, min, rowH)
  for (const bar of bars) accumulateBar(rows, min, rowH, bar)

  const info = findPoc(rows)
  if (!info) return null
  const { from, to } = growValueArea(rows, info.poc, valueAreaFrac)
  const profile: VolumeProfile = {
    rows,
    rowH,
    min,
    maxTotal: info.maxTotal,
    poc: info.poc,
    vaFrom: from,
    vaTo: to,
  }
  return {
    profile,
    developing: developing ? buildDeveloping(bars, min, rowH, count, valueAreaFrac) : null,
  }
}

/** 固定区间分布的完整参数声明；默认值、校验和设置面板都从这里派生。 */
const FRVP_PARAMS = defineParams('fixed-range-vp', {
  rows: { label: '行数', kind: 'number', defaultValue: 24, min: 1, max: 500, step: 1, integer: true, group: '分布' },
  valueAreaPct: { label: '价值区 %', kind: 'number', defaultValue: 70, min: 0, max: 100, step: 1, group: '分布' },
  widthPct: { label: '宽度 %', kind: 'number', defaultValue: 35, min: 0, max: 100, step: 1, group: '分布' },
  side: {
    label: '分布贴边',
    kind: 'select',
    defaultValue: 'left',
    group: '分布',
    options: [
      { value: 'left', label: '左侧' },
      { value: 'right', label: '右侧' },
    ],
  },
  upColor: { label: '上涨成交量', kind: 'color', defaultValue: withAlpha(DRAWING_DIRECTION_COLORS.up, 0.4), group: '成交量' },
  downColor: { label: '下跌成交量', kind: 'color', defaultValue: withAlpha(DRAWING_DIRECTION_COLORS.down, 0.4), group: '成交量' },
  vaUpColor: { label: '价值区上涨', kind: 'color', defaultValue: withAlpha(DRAWING_DIRECTION_COLORS.up, 0.75), group: '成交量' },
  vaDownColor: { label: '价值区下跌', kind: 'color', defaultValue: withAlpha(DRAWING_DIRECTION_COLORS.down, 0.75), group: '成交量' },
  showVah: { label: '显示 VAH', kind: 'boolean', defaultValue: true, group: '水平线' },
  vahColor: { label: 'VAH 颜色', kind: 'color', defaultValue: '@token:text.secondary', group: '水平线' },
  vahStyle: { label: 'VAH 线型', kind: 'lineStyle', defaultValue: 'solid', group: '水平线' },
  showVal: { label: '显示 VAL', kind: 'boolean', defaultValue: true, group: '水平线' },
  valColor: { label: 'VAL 颜色', kind: 'color', defaultValue: '@token:text.secondary', group: '水平线' },
  valStyle: { label: 'VAL 线型', kind: 'lineStyle', defaultValue: 'solid', group: '水平线' },
  showPoc: { label: '显示 POC', kind: 'boolean', defaultValue: true, group: '水平线' },
  pocColor: { label: 'POC 颜色', kind: 'color', defaultValue: '@token:foreground', group: '水平线' },
  pocStyle: { label: 'POC 线型', kind: 'lineStyle', defaultValue: 'solid', group: '水平线' },
  showDevelopingPoc: { label: '发展 POC', kind: 'boolean', defaultValue: false, group: '发展线' },
  developingPocColor: { label: '发展 POC 颜色', kind: 'color', defaultValue: DRAWING_LEVEL_COLORS.unity, group: '发展线' },
  developingPocStyle: { label: '发展 POC 线型', kind: 'lineStyle', defaultValue: 'dotted', group: '发展线' },
  showDevelopingVa: { label: '发展价值区', kind: 'boolean', defaultValue: false, group: '发展线' },
  developingVaColor: { label: '发展价值区颜色', kind: 'color', defaultValue: DRAWING_LEVEL_COLORS.unity, group: '发展线' },
  developingVaStyle: { label: '发展价值区线型', kind: 'lineStyle', defaultValue: 'dotted', group: '发展线' },
})

/** 当前形状的参数类型；由同一份声明推导，不维护第二份接口。 */
type FrvpParams = ReturnType<typeof FRVP_PARAMS.defaults>

/** 固定区间成交量分布：两个时间锚点界定区间，价格跨度与分布全部来自数据。 */
export class FixedRangeVpType extends BaseDrawingType {
  readonly kind = 'fixed-range-vp' as const
  readonly label = '固定区间成交量分布'
  readonly group = 'measure'
  /** 只注册时间轴标签；价格轴不来自锚点。 */
  override readonly axisLabels: 'both' | 'price' | 'time' = 'time'

  protected override paramsCodec() {
    return FRVP_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return identityAnchorSpec([
      { role: 'start', free: 'x', storage: 'vertical' },
      { role: 'end', free: 'x', storage: 'vertical' },
    ])
  }

  /** 三条线的颜色与线型都在参数里，全局样式只保留线宽。 */
  override styleSpec(): StyleSpec {
    return defaultStyleSpec({ strokeColor: false, strokeStyle: false, text: false })
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const [first, second] = drawing.anchors
    if (!first || !second) return null
    const leftIndex = Math.min(first.index, second.index)
    const rightIndex = Math.max(first.index, second.index)
    const start = Math.max(0, Math.ceil(leftIndex))
    const end = Math.min(projection.seriesData.length - 1, Math.floor(rightIndex))
    if (end < start) return null

    const params = drawing.params as FrvpParams
    const bars = projection.seriesData.slice(start, end + 1).map((bar) => ({
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: typeof bar.volume === 'number' && Number.isFinite(bar.volume) ? bar.volume : 0,
    }))
    const result = computeVolumeProfile(
      bars,
      params.rows,
      params.valueAreaPct / 100,
      params.showDevelopingPoc || params.showDevelopingVa,
    )
    if (!result) return null

    const { profile, developing } = result
    const left = projection.xOf(leftIndex)
    const right = projection.xOf(rightIndex)
    const maxWidth = (params.widthPct / 100) * (right - left)
    const growRight = params.side === 'left'
    const anchorX = growRight ? left : right

    const areas: ShapeArea[] = []
    for (let index = 0; index < profile.rows.length; index += 1) {
      const row = profile.rows[index]!
      const total = row.up + row.down
      if (total <= 0) continue
      const yLower = projection.yOf(row.price)
      const yUpper = projection.yOf(row.price + profile.rowH)
      const top = Math.min(yLower, yUpper)
      const bottom = top + Math.max(1, Math.abs(yUpper - yLower) - 1)
      const rowWidth = (total / profile.maxTotal) * maxWidth
      if (rowWidth <= 0) continue
      const rowLeft = growRight ? anchorX : anchorX - rowWidth
      const upWidth = (row.up / total) * rowWidth
      const inValueArea = index >= profile.vaFrom && index <= profile.vaTo
      if (upWidth > 0) {
        areas.push({
          points: [
            { x: rowLeft, y: top },
            { x: rowLeft + upWidth, y: top },
            { x: rowLeft + upWidth, y: bottom },
            { x: rowLeft, y: bottom },
          ],
          role: 'fill',
          style: { fill: inValueArea ? params.vaUpColor : params.upColor },
        })
      }
      if (rowWidth - upWidth > 0) {
        areas.push({
          points: [
            { x: rowLeft + upWidth, y: top },
            { x: rowLeft + rowWidth, y: top },
            { x: rowLeft + rowWidth, y: bottom },
            { x: rowLeft + upWidth, y: bottom },
          ],
          role: 'fill',
          style: { fill: inValueArea ? params.vaDownColor : params.downColor },
        })
      }
    }

    const valY = projection.yOf(valueAreaLow(profile))
    const vahY = projection.yOf(valueAreaHigh(profile))
    const pocY = projection.yOf(pointOfControl(profile))
    const segments: ShapeSegment[] = []
    const pushLine = (
      show: boolean,
      y: number,
      color: string,
      strokeStyle: FrvpParams['vahStyle'],
    ): void => {
      if (!show) return
      segments.push({
        a: { x: left, y },
        b: { x: right, y },
        style: { stroke: color, strokeStyle },
      })
    }
    pushLine(params.showVah, vahY, params.vahColor, params.vahStyle)
    pushLine(params.showVal, valY, params.valColor, params.valStyle)
    pushLine(params.showPoc, pocY, params.pocColor, params.pocStyle)

    const outlines: ShapeOutline[] = []
    if (developing) {
      const toPoints = (points: readonly DevelopingPoint[]) =>
        points.map((point) => ({
          x: projection.xOf(start + point.index),
          y: projection.yOf(point.price),
        }))
      if (params.showDevelopingPoc && developing.poc.length > 1) {
        outlines.push({
          points: toPoints(developing.poc),
          closed: false,
          style: { stroke: params.developingPocColor, strokeStyle: params.developingPocStyle },
        })
      }
      if (params.showDevelopingVa) {
        if (developing.vaHigh.length > 1) {
          outlines.push({
            points: toPoints(developing.vaHigh),
            closed: false,
            style: { stroke: params.developingVaColor, strokeStyle: params.developingVaStyle },
          })
        }
        if (developing.vaLow.length > 1) {
          outlines.push({
            points: toPoints(developing.vaLow),
            closed: false,
            style: { stroke: params.developingVaColor, strokeStyle: params.developingVaStyle },
          })
        }
      }
    }

    const firstIsLeft = first.index <= second.index
    return {
      areas,
      segments,
      outlines,
      handles: [
        { point: { x: left, y: pocY }, anchorIndex: firstIsLeft ? 0 : 1 },
        { point: { x: right, y: pocY }, anchorIndex: firstIsLeft ? 1 : 0 },
      ],
      priceRange: {
        min: profile.min,
        max: profile.min + profile.rowH * profile.rows.length,
      },
    }
  }
}
