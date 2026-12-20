/**
 * 图例行情读数的唯一格式化入口：价格、涨跌与成交量/额。
 *
 * K 线与分时共用同一套基准、符号、精度与颜色规则，投影层只提供原始数值，
 * 避免两条路径各自拼文本后发生格式漂移。文本格式复用 foundation/format 的纯函数。
 */

import {
  formatPriceText,
  formatQuantityText,
  formatSignedText,
} from '@/foundation/format/quoteText.js'
import type { ColorTokens } from '@/foundation/tokens/index.js'
import type { LegendBarChange, LegendText } from '../types.js'
import { LEGEND_READOUT_GAP_PX } from './legendGeometry.js'

export {
  formatPriceText as formatLegendPrice,
  formatQuantityText as formatLegendQuantity,
  formatSignedText as formatLegendSigned,
}

/** 涨跌颜色：正为涨色、负为跌色，零与缺失用正文色。 */
export function legendChangeColor(value: number | null, colors: ColorTokens): string {
  if (value === null || value === 0) return colors.text.primary
  return value > 0 ? colors.candleUpBody : colors.candleDownBody
}

/**
 * 以基准价计算涨跌额、涨跌幅与文本颜色。
 *
 * 基准必须是正的有限数（前收、前一根收盘价），当前价必须是有限数；
 * 任一侧无效时返回 null，图例省略涨跌文本，不伪造 0%。
 */
export function resolveLegendChange(
  current: unknown,
  baseline: unknown,
  colors: ColorTokens,
): LegendBarChange | null {
  if (typeof baseline !== 'number' || !Number.isFinite(baseline) || baseline <= 0) return null
  if (typeof current !== 'number' || !Number.isFinite(current)) return null
  const amount = current - baseline
  const percent = (amount / baseline) * 100
  return { amount, percent, color: legendChangeColor(percent, colors) }
}

/** 涨跌额与涨跌幅是一组读数，统一格式为 `+2.00 (+20.00%)`，组内只空 1/4 格。 */
export function formatLegendChange(change: LegendBarChange, priceDecimals = 2): LegendText[] {
  return [
    { text: formatSignedText(change.amount, priceDecimals), color: change.color },
    {
      text: `(${formatSignedText(change.percent)}%)`,
      color: change.color,
      gapBefore: LEGEND_READOUT_GAP_PX,
    },
  ]
}
