/** 将统一图例上下文转换为 DOM 与外部模板共用的展示行。 */

import type {
  LegendComparisonRow,
  LegendIndicatorRow,
  LegendLayout,
  LegendTemplateContext,
  LegendText,
} from '../types.js'
import { LEGEND_PARAM_GAP_PX } from './legendGeometry.js'
import { formatLegendChange, formatLegendPrice, formatLegendSigned } from './legendQuote.js'
import type { LegendRowContent } from './legendRow.js'

/** 行可选元信息：指标/比较身份、隐藏态与加载态。 */
type LegendRowMeta = Pick<
  LegendRowContent,
  'indicator' | 'comparison' | 'hidden' | 'loading' | 'error'
>

type AddRow = (key: string, texts: LegendText[], meta?: LegendRowMeta) => void

/** 左上角统一展示主品种行情、指标数值与比较品种真实行情。 */
export function projectMainLegendContents(legend: LegendTemplateContext): LegendRowContent[] {
  const { layout, colors } = legend
  const rows: LegendRowContent[] = []
  /** 行情只提供内容；窄屏拆行之后由统一排版入口定位。 */
  const add: AddRow = (key, texts, meta = {}) => {
    rows.push({ key, texts, ...meta })
  }

  if (legend.timeshare)
    pushTimeshareRows(legend.timeshare, layout, colors, add, legend.priceDecimals)
  if (legend.currentBar) pushBarRows(legend.currentBar, layout, colors, add, legend.priceDecimals)
  for (const comparison of legend.comparisons) {
    if (!comparison.identity) continue
    add(
      `comparison:${comparison.identity}`,
      projectComparisonTexts(comparison, colors, legend.priceDecimals),
      {
      comparison: { identity: comparison.identity },
      hidden: comparison.hidden,
      },
    )
  }
  return rows
}

/** 分时行情行：涨跌读数与 K 线共用格式；窄屏拆成两行，宽屏合并为一行。 */
function pushTimeshareRows(
  ts: NonNullable<LegendTemplateContext['timeshare']>,
  layout: LegendLayout,
  colors: LegendTemplateContext['colors'],
  add: AddRow,
  priceDecimals: number,
): void {
  const price = [
    {
      text: `现价 ${formatLegendPrice(ts.price, priceDecimals)}`,
      color: ts.change?.color ?? colors.textPrimary,
    },
    { text: `均价 ${formatLegendPrice(ts.average, priceDecimals)}`, color: colors.textPrimary },
  ]
  const change = ts.change ? formatLegendChange(ts.change, priceDecimals) : []
  const volume = ts.volumeText
    ? [{ text: `成交量 ${ts.volumeText}`, color: colors.textPrimary }]
    : []
  const amount = ts.amountText
    ? [{ text: `成交额 ${ts.amountText}`, color: colors.textPrimary }]
    : []
  if (layout.compact) {
    add('timeshare-price', [...price, ...volume])
    add('timeshare-change', [...change, ...amount])
  } else add('timeshare', [...price, ...change, ...volume, ...amount])
}

/** K 线行情行：窄屏拆成 OHLC 与收盘两行，宽屏合并；涨跌额与涨跌幅紧跟收盘价。 */
function pushBarRows(
  bar: NonNullable<LegendTemplateContext['currentBar']>,
  layout: LegendLayout,
  colors: LegendTemplateContext['colors'],
  add: AddRow,
  priceDecimals: number,
): void {
  const ohl = [
    { text: `O ${formatLegendPrice(bar.open, priceDecimals)}`, color: bar.color },
    { text: `H ${formatLegendPrice(bar.high, priceDecimals)}`, color: colors.textPrimary },
    { text: `L ${formatLegendPrice(bar.low, priceDecimals)}`, color: colors.textPrimary },
  ]
  const change = bar.change ? formatLegendChange(bar.change, priceDecimals) : []
  const close = [
    { text: `C ${formatLegendPrice(bar.close, priceDecimals)}`, color: bar.color },
    ...change,
    ...(bar.volumeText ? [{ text: `Vol ${bar.volumeText}`, color: colors.textPrimary }] : []),
  ]
  if (layout.compact) {
    add('bar-ohl', ohl)
    add('bar-close', close)
  } else add('bar', [...ohl, ...close])
}

/** 比较品种：色点、品种名、现价与比较基准涨幅；缺失值显示 —。 */
function projectComparisonTexts(
  comparison: LegendComparisonRow,
  colors: LegendTemplateContext['colors'],
  priceDecimals: number,
): LegendText[] {
  const name = comparison.name?.trim()
  return [
    { text: '●', color: comparison.color },
    {
      text: name && name !== comparison.symbol ? `${comparison.symbol} ${name}` : comparison.symbol,
      color: colors.textPrimary,
    },
    {
      text:
        comparison.price === null
          ? '现价 —'
          : `现价 ${formatLegendPrice(comparison.price, priceDecimals)}`,
      color: comparison.color,
    },
    {
      text:
        comparison.percent === null ? '涨幅 —' : `涨幅 ${formatLegendSigned(comparison.percent)}%`,
      color: comparison.percentColor,
    },
  ]
}

/** 主副图指标共享名称、参数与数值格式。 */
export function projectIndicatorTexts(
  title: LegendIndicatorRow,
  colors: LegendTemplateContext['colors'],
): LegendText[] {
  return [
    { text: title.name, color: colors.textPrimary },
    ...(title.params?.length
      ? [
          {
            text: `(${title.params.join(',')})`,
            color: colors.textTertiary,
            gapBefore: LEGEND_PARAM_GAP_PX,
          },
        ]
      : []),
    ...(title.values?.map((item) => ({
      text: `${item.label} ${item.formattedValue ?? item.value.toFixed(3)}`,
      color: item.color,
    })) ?? []),
  ]
}
