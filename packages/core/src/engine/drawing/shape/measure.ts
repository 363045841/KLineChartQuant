/**
 * 日期与价格范围（测量框）：两个锚点之间的价格差、百分比、K 线数与自然时长。
 *
 * P0 采用持久框；临时按住拖拽的标尺属于会话工具，后续单独实现。
 */

import { formatDurationText, formatSignedText } from '@/foundation/format/quoteText.js'
import type { Point } from '@/foundation/geometry/index.js'
import { DRAWING_DIRECTION_COLORS } from '@/foundation/tokens/index.js'
import type { ResolvedDrawingAnchor, ResolvedDrawingObject } from '../types.js'
import {
  BaseDrawingType,
  isPointAnchor,
  parseBooleanParam,
  pointAnchorSpec,
  projectPoints,
} from './base.js'
import { DRAWING_SETTING_TAB } from './settings.js'
import type {
  AnchorSpec,
  DrawingProjection,
  ShapeArea,
  ShapeGeometry,
  ShapeOutline,
  ShapeText,
  TypedParamsCodec,
} from './types.js'

/** 测量框参数。 */
type MeasureParams = {
  showPrice: boolean
  showDate: boolean
}

const MEASURE_PARAMS: TypedParamsCodec<MeasureParams> = {
  defaults: () => ({ showPrice: true, showDate: true }),
  parse: (raw) => ({
    showPrice: parseBooleanParam('date-price-range', raw, 'showPrice', true),
    showDate: parseBooleanParam('date-price-range', raw, 'showDate', true),
  }),
  fields: () => [
    {
      path: 'params.showPrice',
      label: '显示价格',
      kind: 'boolean',
      tab: DRAWING_SETTING_TAB.params,
      group: '读数',
    },
    {
      path: 'params.showDate',
      label: '显示时间',
      kind: 'boolean',
      tab: DRAWING_SETTING_TAB.params,
      group: '读数',
    },
  ],
}

/** 读取锚点的绝对时间；脚本索引锚点可能没有时间。 */
function anchorTimeMs(anchor: ResolvedDrawingAnchor): number | null {
  const time = anchor.time
  if (typeof time === 'number' && Number.isFinite(time)) return time
  if (typeof time === 'string') {
    const parsed = Date.parse(time)
    return Number.isFinite(parsed) ? parsed : null
  }
  return null
}

/** 日期与价格范围。 */
export class DatePriceRangeType extends BaseDrawingType {
  readonly kind = 'date-price-range' as const
  readonly label = '日期与价格范围'
  readonly group = 'measure'

  protected override paramsCodec(): TypedParamsCodec<MeasureParams> {
    return MEASURE_PARAMS
  }

  override anchorSpec(): AnchorSpec {
    return pointAnchorSpec(2)
  }

  override geometry(
    drawing: ResolvedDrawingObject,
    projection: DrawingProjection,
  ): ShapeGeometry | null {
    const points = projectPoints(projection, drawing.anchors.slice(0, 2))
    if (!points || points.length < 2) return null
    const [first, second] = drawing.anchors
    if (!first || !second || !isPointAnchor(first) || !isPointAnchor(second)) return null
    const [a, b] = points as [Point, Point]
    const left = Math.min(a.x, b.x)
    const right = Math.max(a.x, b.x)
    const top = Math.min(a.y, b.y)
    const bottom = Math.max(a.y, b.y)
    const up = second.price >= first.price
    const color = up ? DRAWING_DIRECTION_COLORS.up : DRAWING_DIRECTION_COLORS.down
    const box = [
      { x: left, y: top },
      { x: right, y: top },
      { x: right, y: bottom },
      { x: left, y: bottom },
    ]
    const areas: ShapeArea[] = [
      { points: box, role: 'fill', style: { fill: color, fillOpacity: 0.12 } },
    ]
    const outlines: ShapeOutline[] = [{ points: box, closed: true }]

    const params = MEASURE_PARAMS.parse(drawing.params)
    const lines: string[] = []
    if (params.showPrice) {
      const delta = second.price - first.price
      const percent = first.price !== 0 ? (delta / first.price) * 100 : 0
      lines.push(`${formatSignedText(delta)} (${formatSignedText(percent)}%)`)
    }
    if (params.showDate) {
      const bars = Math.abs(Math.round(second.index - first.index))
      const from = anchorTimeMs(first)
      const to = anchorTimeMs(second)
      const duration = from !== null && to !== null ? ` · ${formatDurationText(to - from)}` : ''
      lines.push(`${bars} 根K线${duration}`)
    }

    const texts: ShapeText[] = []
    if (lines.length > 0) {
      const centerY = (top + bottom) / 2
      const lineHeight = 16
      const startY = centerY - ((lines.length - 1) * lineHeight) / 2
      lines.forEach((value, index) => {
        texts.push({
          value,
          point: { x: (left + right) / 2, y: startY + index * lineHeight },
          align: 'center',
          baseline: 'middle',
          style: { textColor: color },
        })
      })
    }

    return {
      areas,
      outlines,
      ...(texts.length === 0 ? {} : { texts }),
      priceRange: {
        min: Math.min(first.price, second.price),
        max: Math.max(first.price, second.price),
      },
    }
  }
}
