/**
 * 能力解释层：能力声明的校验与判定的唯一实现。
 *
 * 输入只有两级：源级声明（Connector 的 probe 或宿主注册声明）与品种级声明（随品种返回）。
 * 判定结果是三态 `yes / no / unknown`，调用方按自己的策略处理 `unknown`，
 * 不再用 `undefined` 或 `false` 混着表示“没声明”。
 */

import type {
  InstrumentCapabilities,
  KLineAdjustment,
  KLinePeriod,
  SourceCapabilities,
  SourceCapabilityQuery,
} from './types.js'
import { BAR_AGGREGATIONS, isFilterableInstrumentType } from './types.js'
import type { StreamChannel, StreamTransports } from '../stream/types.js'

/** 声明判定的三态结果；`unknown` 表示没有声明，而不是“不支持”。 */
export type CapabilityVerdict = 'yes' | 'no' | 'unknown'

/** 一次判定的输入；源级与品种级声明都可缺失。 */
export interface CapabilityView {
  readonly source?: SourceCapabilities
  readonly instrument?: InstrumentCapabilities
}

/** 品种级可请求的行情能力。 */
export type InstrumentCapabilityKind = 'bars' | 'timeShare' | 'timeShareRange'

// ── 判定 ──

/**
 * 源级声明能否服务一次请求。
 *
 * @param view 判定输入
 * @param query 请求的能力范围
 * @returns 已声明满足为 `yes`，已声明不满足为 `no`，没有源级声明为 `unknown`
 */
export function sourceServes(
  view: CapabilityView,
  query: SourceCapabilityQuery,
): CapabilityVerdict {
  const capabilities = view.source
  if (capabilities === undefined) return 'unknown'
  if (
    isFilterableInstrumentType(query.instrumentType) &&
    !capabilities.instrumentTypes.includes(query.instrumentType)
  )
    return 'no'
  if (query.capability === 'timeShare') return capabilities.timeShare === true ? 'yes' : 'no'
  if (query.capability === 'timeShareRange') {
    const range = capabilities.timeShareRange
    if (range === undefined) return 'no'
    if (query.days !== undefined && range.maxTradingDays < query.days) return 'no'
    return 'yes'
  }
  if (query.capability === 'option') {
    const option = capabilities.option
    if (option === undefined) return 'no'
    if (query.surface !== undefined && !option.surfaces.includes(query.surface)) return 'no'
    return 'yes'
  }
  const bars = capabilities.bars
  if (bars === undefined) return 'no'
  if (query.period !== undefined && !bars.periods.includes(query.period)) return 'no'
  if (query.adjustment !== undefined && !bars.adjustments.includes(query.adjustment)) return 'no'
  if (
    query.aggregation !== undefined &&
    capabilities.aggregations !== undefined &&
    !capabilities.aggregations.includes(query.aggregation)
  )
    return 'no'
  return 'yes'
}

/**
 * 品种级声明是否支持某项请求；品种必须自己声明，缺失按不支持处理。
 * @param view 判定输入
 * @param capability 请求的能力种类
 * @returns 是否允许发起该请求
 */
export function instrumentServes(
  view: CapabilityView,
  capability: InstrumentCapabilityKind,
): boolean {
  const capabilities = view.instrument
  if (capabilities === undefined) return false
  if (capability === 'bars') return capabilities.bars !== undefined
  if (capability === 'timeShare') return capabilities.timeShare === true
  return capabilities.timeShareRange !== undefined
}

/** 品种声明的 K 线是否覆盖指定周期与复权。 */
export function supportsBars(
  view: CapabilityView,
  period: KLinePeriod,
  adjustment: KLineAdjustment,
): boolean {
  const bars = view.instrument?.bars
  return (
    bars !== undefined && bars.periods.includes(period) && bars.adjustments.includes(adjustment)
  )
}

/**
 * 当前源与品种共同支持的 K 线周期；这是能力查询的唯一正向入口。
 *
 * 源级声明缺失时不参与收敛（宿主未声明等于不限制），品种级声明是必需事实：
 * 取数路由对显式源只按品种能力校验，这里与路由保持同一条口径。
 *
 * @param view 源级与品种级能力声明
 * @param adjustment 请求的复权方式；省略时只按周期声明取交集
 * @returns 两级声明都支持的周期；没有可用周期时为空数组
 */
export function supportedBarPeriods(
  view: CapabilityView,
  adjustment: KLineAdjustment | undefined,
): readonly KLinePeriod[] {
  const instrument = view.instrument?.bars
  if (instrument === undefined) return []
  if (adjustment !== undefined && !instrument.adjustments.includes(adjustment)) return []
  const source = view.source?.bars
  if (source === undefined) return instrument.periods
  if (adjustment !== undefined && !source.adjustments.includes(adjustment)) return []
  return instrument.periods.filter((period) => source.periods.includes(period))
}

/**
 * 单页根数上限：源级与品种级声明取更严的一侧。
 * @param view 判定输入
 * @returns 声明上限；两侧都未声明时为 undefined
 */
export function barsLimit(view: CapabilityView): number | undefined {
  const limits = [view.source?.bars?.maxBarsPerRequest, view.instrument?.bars?.maxBarsPerRequest]
    .filter((limit): limit is number => limit !== undefined)
  return limits.length === 0 ? undefined : Math.min(...limits)
}

/** 交易日历是品种能力：品种未声明即视为不提供。 */
export function supportsTradingCalendar(view: CapabilityView): boolean {
  return view.instrument?.tradingCalendar === true
}

/** 源是否提供指定实时通道：由已装配的传输映射直接决定。 */
export function supportsStreamChannel(
  streams: StreamTransports | undefined,
  channel: StreamChannel,
): boolean {
  return streams?.[channel] !== undefined
}

/** 源级分时能力：用于展示与源列表，不参与取数判定。 */
export function supportsTimeShare(view: CapabilityView): boolean {
  return view.source?.timeShare === true
}
