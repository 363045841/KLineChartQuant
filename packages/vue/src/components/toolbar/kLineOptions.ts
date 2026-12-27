/**
 * K 线工具栏共享选项：周期/复权能力解析与复权选项定义，供桌面顶栏与移动端周期面板复用。
 */
import { KLineAdjustment, supportedBarPeriods } from '@363045841yyt/klinechart-core/market-data'
import type { SearchableSymbol } from '@vue-src/composables/symbol/useSymbolSearch.js'
import type { KLineLevel } from './kLineLevel.js'

/** 复权方式选项；顶栏下拉与移动端周期面板共用同一份顺序和文案。 */
export const ADJUSTMENT_OPTIONS: ReadonlyArray<{
  readonly label: string
  readonly value: KLineAdjustment
}> = [
  { label: '前复权', value: KLineAdjustment.Qfq },
  { label: '后复权', value: KLineAdjustment.Hfq },
  { label: '仅拆股', value: KLineAdjustment.Splits },
  { label: '不复权', value: KLineAdjustment.None },
]

/**
 * 解析当前品种支持的 K 线周期集合；未声明能力时返回 undefined，表示不限制。
 *
 * @param item 当前品种
 * @returns 可用周期列表或 undefined
 */
export function resolveSupportedKLineLevels(
  item: SearchableSymbol | null | undefined,
): ReadonlyArray<KLineLevel> | undefined {
  const capabilities = item?.capabilities
  if (!capabilities) return undefined
  const periods = supportedBarPeriods({ instrument: capabilities }, undefined)
  return [
    ...(capabilities.timeShare ? (['timeshare'] as const) : []),
    ...((capabilities.timeShareRange?.maxTradingDays ?? 0) >= 5
      ? (['5daytimeshare'] as const)
      : []),
    ...periods,
  ]
}

/**
 * 解析当前品种支持的复权方式；未声明时返回 undefined。
 *
 * @param item 当前品种
 * @returns 可用复权方式或 undefined
 */
export function resolveSupportedKLineAdjustments(
  item: SearchableSymbol | null | undefined,
): ReadonlyArray<KLineAdjustment> | undefined {
  return item?.capabilities?.bars?.adjustments
}
