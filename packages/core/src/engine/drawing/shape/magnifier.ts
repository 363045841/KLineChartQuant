/**
 * 放大镜：框选一块区域，在框内按真实时间/价格重画同一段行情的更细周期 K 线。
 *
 * 主图序列与蜡烛渲染都不参与：这里只输出「不透明背景 + 更细周期 K 线 + 边框」，
 * 数据由 `projection.data` 注入；命中与价格范围路径没有数据，只输出锚点矩形。
 */

import type { PrimaryRendererType } from '@/engine/chartModel/index.js'
import type { Point } from '@/foundation/geometry/index.js'
import { periodMs } from '@/foundation/time/period.js'
import { withAlpha } from '@/foundation/tokens/index.js'
import type { KLineData } from '@/foundation/types/price.js'
import type { DrawingDataFrame, DrawingSeriesQuery, DrawingSeriesState } from '../data/types.js'
import { formatTimeframeLabel } from '../data/impl/finerTimeframes.js'
import type { ResolvedDrawingObject } from '../types.js'
import { BaseDrawingType, pointAnchorSpec, projectPoints } from './base.js'
import { defineParams } from './params.js'
import { defaultStyleSpec } from './style.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeArea,
  ShapeControlRegion,
  ShapeGeometry,
  ShapeOutline,
  ShapeSegment,
  ShapeText,
  StyleSpec,
} from './types.js'

/** 参数：更细周期与涨跌色；档位来自数据源能力，颜色是主题 Token。 */
const MAGNIFIER_PARAMS = defineParams('magnifier', {
  // 具体档位由数据源能力在读取设置时注入，形状不维护周期列表。
  timeframe: { kind: 'period', defaultValue: 'auto', label: '更细周期' },
  upColor: { kind: 'color', defaultValue: '@token:candleUpBody', label: '上涨 K 线' },
  downColor: { kind: 'color', defaultValue: '@token:candleDownBody', label: '下跌 K 线' },
})

/** 周期 chip 的固定尺寸；命中与绘制共用，标签长度不改变可点区域。 */
const CHIP_WIDTH = 46
const CHIP_HEIGHT = 17
const CHIP_MARGIN = 4
const CHIP_FONT_SIZE = 10

/** 提示文字的最小可见尺寸；过小的框不画文字。 */
const NOTICE_MIN_WIDTH = 60
const NOTICE_MIN_HEIGHT = 20

/** 实体宽度占单根 cell 的比例。 */
const BODY_RATIO = 0.7

/** OHLC 柱的开收盘短横长度比例。 */
const TICK_RATIO = 0.35

/** 窗口：两个锚点落在图表 K 线上的下标与时间。 */
interface MagnifierWindow {
  readonly from: number
  readonly to: number
  readonly leftIndex: number
  readonly rightIndex: number
}

/** 一帧内的一根可绘制柱；已裁剪到框内。 */
interface MagnifierCell {
  readonly x0: number
  readonly x1: number
  readonly open: number
  readonly high: number
  readonly low: number
  readonly close: number
}

/** 把数值限制在闭区间内。 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** 框的四个角，顺时针；背景与边框共用同一份多边形。 */
function boxPolygon(left: number, top: number, right: number, bottom: number): Point[] {
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom },
  ]
}

/** 用锚点下标定位图表 K 线窗口；下标越界时收敛到已加载数据。 */
function resolveWindow(
  drawing: ResolvedDrawingObject,
  seriesData: readonly KLineData[],
): MagnifierWindow | null {
  const [first, second] = drawing.anchors
  if (!first || !second || drawing.anchors.length < 2) return null
  if (seriesData.length === 0) return null
  const rawLeft = Math.round(Math.min(first.index, second.index))
  const rawRight = Math.round(Math.max(first.index, second.index))
  if (!Number.isFinite(rawLeft) || !Number.isFinite(rawRight)) return null
  const last = seriesData.length - 1
  const leftIndex = clamp(rawLeft, 0, last)
  const rightIndex = clamp(rawRight, leftIndex, last)
  const from = seriesData[leftIndex]!.timestamp
  const to = seriesData[rightIndex]!.timestamp
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null
  return { from, to, leftIndex, rightIndex }
}

/** 形状参数里声明的窗口；`dataQuery` 与几何共用这一份计算。 */
function queryOf(
  drawing: ResolvedDrawingObject,
  seriesData: readonly KLineData[],
  chartBarMs: number,
): DrawingSeriesQuery | null {
  const window = resolveWindow(drawing, seriesData)
  if (!window) return null
  const params = MAGNIFIER_PARAMS.parse(drawing.params)
  return { timeframe: params.timeframe, from: window.from, to: window.to + chartBarMs }
}

/** 数据不可用时的提示文案；每种原因都有确定说法。 */
function unavailableText(
  reason: Extract<DrawingSeriesState, { state: 'unavailable' }>['reason'],
): string {
  switch (reason) {
    case 'none-lower':
      return '当前数据源没有更细周期'
    case 'too-wide':
      return '范围过大，请缩小选区'
    case 'fetch-failed':
      return '更细周期数据加载失败'
  }
}

/**
 * 放大镜形状。
 *
 * 不透明背景盖住原蜡烛，框内只画更细周期数据；未选中时只留边框，
 * 选中时在左下角出现周期 chip，可点开修改。
 */
export class MagnifierType extends BaseDrawingType {
  readonly kind = 'magnifier' as const
  readonly label = '放大镜'
  readonly group = 'measure'
  override readonly placement = 'drag' as const

  protected override paramsCodec() {
    return MAGNIFIER_PARAMS
  }

  override styleSpec(): StyleSpec {
    return defaultStyleSpec({
      fill: true,
      defaults: {
        stroke: '@token:foreground',
        fill: '@token:chartBackground',
        textColor: '@token:text.secondary',
        strokeWidth: 1,
      },
    })
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  dataQuery(drawing: ResolvedDrawingObject, frame: DrawingDataFrame): DrawingSeriesQuery | null {
    return queryOf(drawing, frame.seriesData, frame.chartBarMs)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    const [first, second] = points
    const left = Math.min(first!.x, second!.x)
    const right = Math.max(first!.x, second!.x)
    const top = Math.min(first!.y, second!.y)
    const bottom = Math.max(first!.y, second!.y)
    if (!(right - left > 1) || !(bottom - top > 1)) return null

    // 放置预览只画虚线框：拖动期间不读数据，也不铺不透明背景。
    if (projection.preview === true) {
      return { segments: dashedBox(left, top, right, bottom) }
    }

    const areas: ShapeArea[] = [{ points: boxPolygon(left, top, right, bottom), role: 'fill' }]
    const outlines: ShapeOutline[] = []
    const segments: ShapeSegment[] = []
    const texts: ShapeText[] = []

    const data = projection.data
    let timeframe: string = MAGNIFIER_PARAMS.parse(drawing.params).timeframe
    let showChip = true
    const state = data?.state ?? null

    if (state) {
      if (state.state === 'unavailable') {
        // 没有任何更细档位时 chip 也没有可选内容，不再显示周期控件。
        showChip = state.reason !== 'none-lower'
        pushNotice(texts, unavailableText(state.reason), left, top, right, bottom)
      } else {
        timeframe = state.timeframe
        if (state.state === 'loading') {
          pushNotice(texts, '加载中…', left, top, right, bottom)
        } else if (state.state === 'empty') {
          pushNotice(texts, '无数据', left, top, right, bottom)
        } else {
          drawSeries(
            drawing,
            projection,
            state,
            data!.seriesRenderer,
            { left, top, right, bottom },
            { areas, outlines, segments },
          )
        }
      }
    }

    // 边框最后输出，保证压在 K 线之上。
    segments.push(...solidBox(left, top, right, bottom))

    const controls: ShapeControlRegion[] = []
    if (projection.selected === true && showChip) {
      drawChip(drawing, timeframe, { left, top, right, bottom }, { areas, segments, texts, controls })
    }

    return {
      areas,
      segments,
      texts,
      ...(outlines.length === 0 ? {} : { outlines }),
      ...(controls.length === 0 ? {} : { controls }),
    }
  }
}

/** 虚线框：放置预览专用，没有背景和内容。 */
function dashedBox(left: number, top: number, right: number, bottom: number): ShapeSegment[] {
  return [
    { a: { x: left, y: top }, b: { x: right, y: top }, dashed: true },
    { a: { x: right, y: top }, b: { x: right, y: bottom }, dashed: true },
    { a: { x: right, y: bottom }, b: { x: left, y: bottom }, dashed: true },
    { a: { x: left, y: bottom }, b: { x: left, y: top }, dashed: true },
  ]
}

/** 实线边框；作为最后四条线段输出。 */
function solidBox(left: number, top: number, right: number, bottom: number): ShapeSegment[] {
  return [
    { a: { x: left, y: top }, b: { x: right, y: top } },
    { a: { x: right, y: top }, b: { x: right, y: bottom } },
    { a: { x: right, y: bottom }, b: { x: left, y: bottom } },
    { a: { x: left, y: bottom }, b: { x: left, y: top } },
  ]
}

/** 框内居中的状态提示；框太小时不画，避免文字压到 K 线。 */
function pushNotice(
  texts: ShapeText[],
  value: string,
  left: number,
  top: number,
  right: number,
  bottom: number,
): void {
  if (right - left < NOTICE_MIN_WIDTH || bottom - top < NOTICE_MIN_HEIGHT) return
  texts.push({
    value,
    point: { x: (left + right) / 2, y: (top + bottom) / 2 },
    align: 'center',
    baseline: 'middle',
    style: { fontSize: 11 },
  })
}

/** 左下角的周期 chip：固定宽高，背景与边框取自图元样式。 */
function drawChip(
  drawing: ResolvedDrawingObject,
  timeframe: string,
  box: { readonly left: number; readonly top: number; readonly right: number; readonly bottom: number },
  target: {
    readonly areas: ShapeArea[]
    readonly segments: ShapeSegment[]
    readonly texts: ShapeText[]
    readonly controls: ShapeControlRegion[]
  },
): void {
  const { left, right, bottom } = box
  if (right - left < CHIP_WIDTH + CHIP_MARGIN * 2 || box.bottom - box.top < CHIP_HEIGHT + CHIP_MARGIN * 2) {
    return
  }
  const x = left + CHIP_MARGIN
  const y = bottom - CHIP_HEIGHT - CHIP_MARGIN
  target.areas.push({
    points: boxPolygon(x, y, x + CHIP_WIDTH, y + CHIP_HEIGHT),
    role: 'fill',
    style: { fill: drawing.style.fill ?? drawing.style.stroke },
  })
  const border = withAlpha(drawing.style.stroke, 0.28)
  target.segments.push(
    { a: { x, y }, b: { x: x + CHIP_WIDTH, y }, style: { stroke: border } },
    {
      a: { x: x + CHIP_WIDTH, y },
      b: { x: x + CHIP_WIDTH, y: y + CHIP_HEIGHT },
      style: { stroke: border },
    },
    {
      a: { x: x + CHIP_WIDTH, y: y + CHIP_HEIGHT },
      b: { x, y: y + CHIP_HEIGHT },
      style: { stroke: border },
    },
    { a: { x, y: y + CHIP_HEIGHT }, b: { x, y }, style: { stroke: border } },
  )
  target.texts.push({
    value: formatTimeframeLabel(timeframe),
    point: { x: x + 5, y: y + CHIP_HEIGHT / 2 },
    align: 'left',
    baseline: 'middle',
    style: { fontSize: CHIP_FONT_SIZE },
  })
  const ink = drawing.style.textColor ?? drawing.style.stroke
  const caretX = x + CHIP_WIDTH - 10
  const caretY = y + CHIP_HEIGHT / 2
  target.segments.push(
    { a: { x: caretX, y: caretY - 1.5 }, b: { x: caretX + 3, y: caretY + 1.5 }, style: { stroke: ink } },
    { a: { x: caretX + 3, y: caretY + 1.5 }, b: { x: caretX + 6, y: caretY - 1.5 }, style: { stroke: ink } },
  )
  target.controls.push({
    id: 'timeframe',
    rect: { x, y, width: CHIP_WIDTH, height: CHIP_HEIGHT },
  })
}

/** 框的屏幕范围；绘制与裁剪共用。 */
interface BoxRect {
  readonly left: number
  readonly top: number
  readonly right: number
  readonly bottom: number
}

/** 裁剪后的输出桶；数据绘制只向这里追加原语。 */
interface CellOutput {
  readonly areas: ShapeArea[]
  readonly outlines: ShapeOutline[]
  readonly segments: ShapeSegment[]
}

/**
 * 把更细周期数据画进框内。
 *
 * 每根子 bar 落在父 K 线格内；窄于 1 像素的相邻 bar 合并成同一列，
 * 输出原语数不超过框宽，不会因数据密度产生几千条线段。
 */
function drawSeries(
  drawing: ResolvedDrawingObject,
  projection: DrawingProjection,
  state: Extract<DrawingSeriesState, { state: 'ready' }>,
  renderer: PrimaryRendererType,
  box: BoxRect,
  output: CellOutput,
): void {
  const seriesData = projection.seriesData
  const window = resolveWindow(drawing, seriesData)
  if (!window) return
  const params = MAGNIFIER_PARAMS.parse(drawing.params)
  const barMs = periodMs(state.timeframe)
  const cells = layoutCells(seriesData, state.bars, window, barMs, projection, box)
  for (const cell of cells) {
    drawCell(cell, renderer, {
      box,
      yOf: (price) => projection.yOf(price),
      upColor: params.upColor,
      downColor: params.downColor,
      output,
    })
  }
}

/** 子 bar 在屏幕上的分布；窄于 1 像素的相邻 bar 合并成同一列。 */
function layoutCells(
  seriesData: readonly KLineData[],
  bars: readonly KLineData[],
  window: MagnifierWindow,
  barMs: number,
  projection: DrawingProjection,
  box: BoxRect,
): MagnifierCell[] {
  const cells: MagnifierCell[] = []
  const coalesced = new Map<number, MagnifierCell>()
  const startX = projection.xOf(window.leftIndex)
  const nextX = projection.xOf(window.leftIndex + 1)
  const step = nextX - startX
  if (!Number.isFinite(step) || step <= 0) return cells
  let barIndex = 0
  for (let parent = window.leftIndex; parent <= window.rightIndex; parent += 1) {
    const parentStart = seriesData[parent]!.timestamp
    const parentEnd = seriesData[parent + 1]?.timestamp ?? parentStart + barMs
    const center = projection.xOf(parent)
    if (!Number.isFinite(center)) continue
    const cellLeft = center - step / 2
    const span = parentEnd > parentStart ? parentEnd - parentStart : barMs
    while (barIndex < bars.length && bars[barIndex]!.timestamp < parentStart) barIndex += 1
    while (barIndex < bars.length) {
      const bar = bars[barIndex]!
      if (bar.timestamp >= parentEnd) break
      barIndex += 1
      const cellStart = cellLeft + ((bar.timestamp - parentStart) / span) * step
      const cellEnd = cellLeft + ((bar.timestamp + barMs - parentStart) / span) * step
      const x0 = Math.max(box.left, cellStart)
      const x1 = Math.min(box.right, cellEnd)
      if (!(x1 > x0)) continue
      if (x1 - x0 >= 1) {
        cells.push({ x0, x1, open: bar.open, high: bar.high, low: bar.low, close: bar.close })
        continue
      }
      const column = clamp(Math.round((x0 + x1) / 2), Math.ceil(box.left), Math.floor(box.right))
      const existing = coalesced.get(column)
      coalesced.set(column, {
        x0: column,
        x1: column + 1,
        open: existing?.open ?? bar.open,
        high: existing ? Math.max(existing.high, bar.high) : bar.high,
        low: existing ? Math.min(existing.low, bar.low) : bar.low,
        close: bar.close,
      })
    }
  }
  for (const cell of coalesced.values()) cells.push(cell)
  return cells
}

/** 单根柱的绘制依赖。 */
interface CellStyle {
  readonly box: BoxRect
  readonly yOf: (price: number) => number
  readonly upColor: string
  readonly downColor: string
  readonly output: CellOutput
}

/** 按主序列渲染类型画一根柱：蜡烛、空心蜡烛、OHLC 柱或高低线。 */
function drawCell(cell: MagnifierCell, renderer: PrimaryRendererType, style: CellStyle): void {
  const rawHigh = style.yOf(cell.high)
  const rawLow = style.yOf(cell.low)
  // 整根柱都在框外时直接丢弃，避免价格轴边缘出现 1px 伪柱。
  if (!Number.isFinite(rawHigh) || !Number.isFinite(rawLow)) return
  if (rawLow < style.box.top || rawHigh > style.box.bottom) return
  const x = (cell.x0 + cell.x1) / 2
  const color = cell.close >= cell.open ? style.upColor : style.downColor
  const yHigh = clamp(rawHigh, style.box.top, style.box.bottom)
  const yLow = clamp(rawLow, style.box.top, style.box.bottom)
  const yOpen = clamp(style.yOf(cell.open), style.box.top, style.box.bottom)
  const yClose = clamp(style.yOf(cell.close), style.box.top, style.box.bottom)
  if (![yHigh, yLow, yOpen, yClose].every(Number.isFinite)) return

  // 影线：所有 OHLC 形态共有；完全落在框外时跳过。
  if (yLow - yHigh > 0.5) {
    style.output.segments.push({
      a: { x, y: yHigh },
      b: { x, y: yLow },
      style: { stroke: color },
    })
  }

  const mode = rendererMode(renderer)
  if (mode === 'high-low') return
  if (mode === 'ohlc-bar') {
    const tick = Math.max(1, (cell.x1 - cell.x0) * TICK_RATIO)
    style.output.segments.push(
      {
        a: { x: Math.max(cell.x0, x - tick), y: yOpen },
        b: { x, y: yOpen },
        style: { stroke: color },
      },
      {
        a: { x, y: yClose },
        b: { x: Math.min(cell.x1, x + tick), y: yClose },
        style: { stroke: color },
      },
    )
    return
  }

  const bodyWidth = Math.max(1, Math.min(cell.x1 - cell.x0, (cell.x1 - cell.x0) * BODY_RATIO))
  const bodyLeft = Math.max(cell.x0, x - bodyWidth / 2)
  const bodyRight = Math.min(cell.x1, x + bodyWidth / 2)
  if (!(bodyRight > bodyLeft)) return
  const half = Math.max(0.5, Math.abs(yClose - yOpen) / 2)
  const middle = (yOpen + yClose) / 2
  const bodyTop = Math.max(style.box.top, middle - half)
  const bodyBottom = Math.min(style.box.bottom, middle + half)
  if (!(bodyBottom > bodyTop)) return
  const points = boxPolygon(bodyLeft, bodyTop, bodyRight, bodyBottom)
  if (mode === 'hollow-candlestick' && cell.close >= cell.open) {
    style.output.outlines.push({ points, closed: true, style: { stroke: color } })
  } else {
    style.output.areas.push({ points, role: 'fill', style: { fill: color } })
  }
}

/**
 * 主序列渲染类型 → 放大镜内的画法。
 *
 * 折线/面积/足迹没有可放大的 OHLC 结构，统一按蜡烛绘制；
 * 其余 OHLC 形态逐一镜像主图。
 */
function rendererMode(
  renderer: PrimaryRendererType,
): 'candlestick' | 'hollow-candlestick' | 'ohlc-bar' | 'high-low' {
  switch (renderer) {
    case 'hollow-candlestick':
      return 'hollow-candlestick'
    case 'ohlc-bar':
      return 'ohlc-bar'
    case 'high-low':
      return 'high-low'
    default:
      return 'candlestick'
  }
}
