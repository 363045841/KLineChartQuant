/** 图表主品种切换：把统一品种描述收敛到当前周期/复权并写入控制器。 */

import {
  type ChartController,
  isTimeShareDataView,
  type SymbolInfo,
  TIME_SHARE_PERIOD,
} from '@363045841yyt/klinechart-core/controllers'
import {
  type InstrumentDescriptor,
  isKLineAdjustment,
  isKLinePeriod,
  KLineAdjustment,
  KLinePeriod,
} from '@363045841yyt/klinechart-core/market-data'
import { type SymbolSpecSelection, toSymbolSpec } from './symbolSpec.js'

/** 切换前图表所处的周期、复权与日期边界；调用方缺省时从控制器读取。 */
export type ChartSymbolSelection = SymbolSpecSelection

/** 将统一品种转换为旧 controller 目录结构，仅用于兼容边界。 */
function toLegacySymbolInfo(item: InstrumentDescriptor): SymbolInfo {
  return {
    id: item.id,
    instrumentType: item.instrumentType,
    marketModelId: item.marketModelId,
    capabilities: item.capabilities,
    tickSize: item.tickSize,
    lotSize: item.lotSize,
    currency: item.currency,
    symbol: item.symbol,
    market: item.marketModelId ?? '',
    description: item.name,
    exchange: item.exchange,
    source: item.source,
    params: item.providerRef,
  }
}

/** 主品种切换所需的最小控制器契约。 */
export type ChartSymbolSwitchTarget = Pick<
  ChartController,
  'symbols' | 'chartMode' | 'registerSymbols' | 'setPrimaryMarket'
>

/**
 * 读取控制器当前的主品种选择。
 * @param controller 图表控制器
 * @returns 周期、复权与日期边界
 */
function readChartSymbolSelection(controller: ChartSymbolSwitchTarget): ChartSymbolSelection {
  const active = controller.symbols.peek()[0]
  return {
    period: isTimeShareDataView(controller.chartMode.peek())
      ? TIME_SHARE_PERIOD
      : (active?.period ?? KLinePeriod.Daily),
    adjust:
      active?.adjust !== undefined && isKLineAdjustment(active.adjust)
        ? active.adjust
        : KLineAdjustment.None,
    bounds: active,
  }
}

/** 品种能力之外的周期/复权在切换时收敛，避免请求不受支持的序列。 */
function resolveSelection(
  item: InstrumentDescriptor,
  current: ChartSymbolSelection,
): Pick<ChartSymbolSelection, 'period' | 'adjust'> {
  const capabilities = item.capabilities
  const periods = capabilities?.bars?.periods ?? []
  const periodSupported =
    current.period === TIME_SHARE_PERIOD
      ? capabilities?.timeShare === true
      : isKLinePeriod(current.period) && periods.includes(current.period)
  const period = periodSupported
    ? current.period
    : (periods[0] ?? (capabilities?.timeShare ? TIME_SHARE_PERIOD : current.period))

  const adjustments = capabilities?.bars?.adjustments ?? []
  const adjust =
    adjustments.length > 0 && !adjustments.includes(current.adjust)
      ? adjustments[0]!
      : current.adjust
  return { period, adjust }
}

/**
 * 把品种切换为图表主品种。
 * @param controller 图表控制器
 * @param item 目标品种
 * @param current 图表当前选择；缺省时从控制器读取，独立调用方无需重复推导
 * @returns 主品种切换完成 Promise
 */
export function switchChartSymbol(
  controller: ChartSymbolSwitchTarget,
  item: InstrumentDescriptor,
  current: ChartSymbolSelection = readChartSymbolSelection(controller),
): Promise<void> {
  const selection = { ...current, ...resolveSelection(item, current) }
  controller.registerSymbols([toLegacySymbolInfo(item)])
  return controller.setPrimaryMarket(toSymbolSpec(item, selection))
}
