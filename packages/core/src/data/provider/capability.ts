/**
 * 能力解释层：能力声明的校验与判定的唯一实现。
 *
 * 输入只有两级：源级声明（Connector 的 probe 或宿主注册声明）与品种级声明（随品种返回）。
 * 判定结果是三态 `yes / no / unknown`，调用方按自己的策略处理 `unknown`，
 * 不再用 `undefined` 或 `false` 混着表示“没声明”。
 */

import type {
  BarAggregation,
  BarCapability,
  InstrumentCapabilities,
  KLineAdjustment,
  KLinePeriod,
  MarketModel,
  SourceCapabilities,
  SourceCapabilityQuery,
  TimeShareRangeCapability,
} from './types.js'
import { BAR_AGGREGATIONS, isFilterableInstrumentType } from './types.js'

/** 声明判定的三态结果；`unknown` 表示没有声明，而不是“不支持”。 */
export type CapabilityVerdict = 'yes' | 'no' | 'unknown'

/** 一次判定的输入；源级与品种级声明都可缺失。 */
export interface CapabilityView {
  readonly source?: SourceCapabilities
  readonly instrument?: InstrumentCapabilities
}

/** 品种级可请求的行情能力。 */
export type InstrumentCapabilityKind = 'bars' | 'timeShare' | 'timeShareRange'

// ── 声明校验 ──

/** 只接受普通对象：null、数组和标量都不是能力声明。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 是否有限数；NaN 与 Infinity 进入比较或请求体后会把错误扩散到下游。 */
function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value)
}

/** 是否为受支持的聚合口径；未知取值按未声明处理。 */
function isBarAggregation(value: unknown): value is BarAggregation {
  return typeof value === 'string' && (BAR_AGGREGATIONS as readonly string[]).includes(value)
}

/** 市场常规时段形状。 */
function isSessionRange(value: unknown): boolean {
  return (
    isRecord(value) &&
    isFiniteNumber(value.open) &&
    isFiniteNumber(value.close) &&
    value.open >= 0 &&
    value.close > value.open
  )
}

/** K 线能力：periods/adjustments 由 `.includes` 读取，单页上限参与 Math.min。 */
function isBarCapability(value: unknown): value is BarCapability {
  return (
    isRecord(value) &&
    Array.isArray(value.periods) &&
    Array.isArray(value.adjustments) &&
    (value.maxBarsPerRequest === undefined || isFiniteNumber(value.maxBarsPerRequest))
  )
}

/** 多日分时能力：可查询天数参与比较。 */
function isTimeShareRangeCapability(value: unknown): value is TimeShareRangeCapability {
  return isRecord(value) && isFiniteNumber(value.maxTradingDays)
}

/** 品种能力里的布尔标志必须显式给出 true / false。 */
function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean'
}

/** 足迹能力声明是否完整。 */
function isFootprintCapability(value: unknown): boolean {
  return isRecord(value) && isBoolean(value.history) && isBoolean(value.live)
}

/** 参与筛选与请求的字段形状；未列出的字段不校验。 */
function hasUsableShapes(value: Record<string, unknown>): boolean {
  return (
    (value.bars === undefined || isBarCapability(value.bars)) &&
    (value.aggregations === undefined ||
      (Array.isArray(value.aggregations) &&
        value.aggregations.length > 0 &&
        value.aggregations.every(isBarAggregation))) &&
    (value.timeShareRange === undefined || isTimeShareRangeCapability(value.timeShareRange)) &&
    (value.footprint === undefined || isFootprintCapability(value.footprint))
  )
}

/**
 * 校验品种级能力声明形状。
 * @param value 网络响应中的能力字段，未经类型系统保证
 * @returns 是否为符合协议形状的品种级能力声明
 */
function isInstrumentCapabilities(value: unknown): value is InstrumentCapabilities {
  return (
    isRecord(value) &&
    isBarCapability(value.bars) &&
    isBoolean(value.tradingCalendar) &&
    isBoolean(value.timeShare) &&
    hasUsableShapes(value)
  )
}

/**
 * 校验品种级能力声明。
 * @param value 网络响应中的能力字段，未经类型系统保证
 * @returns 合法的能力声明；能力整体缺失或形状不合协议时返回 undefined
 */
export function readInstrumentCapabilities(
  value: unknown,
): InstrumentCapabilities | undefined {
  return isInstrumentCapabilities(value) ? value : undefined
}

/**
 * 校验源级能力声明形状。
 * @param value 网络响应中的能力字段，未经类型系统保证
 * @returns 是否为符合协议形状的源级能力声明
 */
function isSourceCapabilities(value: unknown): value is SourceCapabilities {
  return (
    isRecord(value) &&
    Array.isArray(value.instrumentTypes) &&
    Array.isArray(value.aggregations) &&
    value.aggregations.length > 0 &&
    value.aggregations.every(isBarAggregation) &&
    isBoolean(value.liveBars) &&
    isBoolean(value.timeShare) &&
    hasUsableShapes(value)
  )
}

/**
 * 校验源级能力声明。
 * `instrumentTypes` 是流转筛选的必需条件，缺失或非数组时整份声明不可用。
 * @param value 网络响应中的能力字段，未经类型系统保证
 * @returns 合法的源级能力声明；缺失必需字段或形状不合协议时返回 undefined
 */
export function readSourceCapabilities(value: unknown): SourceCapabilities | undefined {
  return isSourceCapabilities(value) ? value : undefined
}

/**
 * 校验探测响应里的市场模型数组。
 *
 * @param value wire 上的 marketModels 原始值
 * @returns 合法模型数组；缺失表示未声明，形状不合法为 undefined
 */
export function readMarketModels(value: unknown): ReadonlyArray<MarketModel> | undefined {
  if (value === undefined) return undefined
  if (!Array.isArray(value)) return undefined
  for (const item of value) {
    if (!isRecord(item)) return undefined
    if (typeof item.id !== 'string' || !item.id.trim()) return undefined
    if (typeof item.timeZone !== 'string' || !item.timeZone.trim()) return undefined
    const boundary = item.dayBoundary
    if (
      !isRecord(boundary) ||
      typeof boundary.time !== 'string' ||
      typeof boundary.zone !== 'string'
    )
      return undefined
    if (!Array.isArray(item.sessions) || !item.sessions.every(isSessionRange)) return undefined
    if (!isFiniteNumber(item.slotMinutes) || item.slotMinutes <= 0) return undefined
    if (!isBarAggregation(item.defaultAggregation)) return undefined
    if (
      !Array.isArray(item.supportedAggregations) ||
      !item.supportedAggregations.every(isBarAggregation)
    )
      return undefined
    if (!isFiniteNumber(item.pageLimit) || item.pageLimit <= 0) return undefined
    if (!Array.isArray(item.tradingDays)) return undefined
  }
  return value as ReadonlyArray<MarketModel>
}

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

/** 源级实时能力：用于展示与源列表，不参与取数判定。 */
export function supportsLiveBars(view: CapabilityView): boolean {
  return view.source?.liveBars === true
}

/** 源级分时能力：用于展示与源列表，不参与取数判定。 */
export function supportsTimeShare(view: CapabilityView): boolean {
  return view.source?.timeShare === true
}
