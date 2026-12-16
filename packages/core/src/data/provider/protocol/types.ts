/**
 * 行情协议传输层的类型入口：wire DTO 全部来自 Schema 生成的 generated.ts，
 * 本文件只声明端点常量、传输接口和向后兼容的协议类型别名，不再手写字段定义。
 */
import type {
  BarCapability,
  BarsData,
  BarsRequest,
  FootprintData as GeneratedFootprintData,
  FootprintRequest,
  InstrumentCapabilities,
  InstrumentDescriptor as GeneratedInstrumentDescriptor,
  InstrumentReference,
  InstrumentSearchData,
  InstrumentSearchRequest,
  KLineAdjustment,
  KLinePeriod,
  MarketModel,
  ProtocolErrorCode as GeneratedProtocolErrorCode,
  ProbeData,
  SourceCapabilities as GeneratedSourceCapabilities,
  TimeShareData,
  TimeShareDay,
  TimeShareItem,
  TimeShareRangeCapability,
  TimeShareRangeData,
  TimeShareRangeRequest,
  TimeShareRequest,
  TradingCalendarData,
  TradingCalendarRequest,
  Bar as GeneratedBar,
  ErrorEnvelope,
  SuccessEnvelope,
} from './generated.js'

// 协议名
export const V2_PROTOCOL_NAME = 'market-data-v2' as const
// 协议版本号；Connector 的 protocol.Version 必须与之一致
export const V2_PROTOCOL_VERSION = '2' as const

// v2 协议 HTTP 端点路径
const V2_API_BASE = '/api/v2/market-data'

/** v2 协议端点路径；wire 契约的唯一来源是 Schema 与端点表。 */
export const V2_ENDPOINTS = {
  footprintRange: `${V2_API_BASE}/footprint/range`,
  /** 按来源分组的端点路径：probe / stream / quotes 由调用方拼接 sourceId。 */
  sources: `${V2_API_BASE}/sources`,
  instrumentsSearch: `${V2_API_BASE}/instruments/search`,
  bars: `${V2_API_BASE}/bars`,
  tradingCalendar: `${V2_API_BASE}/trading-calendar`,
  timeShare: `${V2_API_BASE}/timeshare`,
  timeShareRange: `${V2_API_BASE}/timeshare/range`,
} as const

/** 成功 envelope 的泛型 data 视图；字段契约直接继承 Schema 生成的 SuccessEnvelope。 */
export type ProtocolEnvelope<T> = Omit<SuccessEnvelope, 'data'> & { data: T }

/** 失败 envelope：复用 Schema 生成的 ErrorEnvelope 结构。 */
export type ProtocolErrorEnvelope = ErrorEnvelope

/** v2 可返回的稳定错误码。 */
export type ProtocolErrorCode = GeneratedProtocolErrorCode

export const SOURCE_REJECTION_CODES = [
  'UNSUPPORTED_CAPABILITY',
  'INSTRUMENT_NOT_FOUND',
] as const satisfies ReadonlyArray<ProtocolErrorCode>

export type ProtocolSourceRejectionCode = (typeof SOURCE_REJECTION_CODES)[number]

// 以下别名全部指向 Schema 生成的 DTO；字段以 protocol.schema.json 为准。
export type ProtocolSourceCapabilities = GeneratedSourceCapabilities
export type ProtocolSourceProbe = ProbeData
export type ProtocolInstrumentDescriptor = GeneratedInstrumentDescriptor
export type ProtocolInstrumentReference = InstrumentReference
export type ProtocolInstrumentCapabilities = InstrumentCapabilities
export type ProtocolBarCapability = BarCapability
export type ProtocolBarRequest = BarsRequest
export type ProtocolBarSeries = BarsData
export type ProtocolTradingCalendarRequest = TradingCalendarRequest
export type ProtocolTradingCalendar = TradingCalendarData
export type ProtocolKLineItem = GeneratedBar
export type ProtocolTimeShareRequest = TimeShareRequest
export type ProtocolTimeShareItem = TimeShareItem
export type ProtocolTimeShareSeries = TimeShareData
export type ProtocolTimeShareRangeCapability = TimeShareRangeCapability
export type ProtocolTimeShareRangeRequest = TimeShareRangeRequest
export type ProtocolTimeShareDay = TimeShareDay
export type ProtocolTimeShareRangeSeries = TimeShareRangeData
export type ProtocolInstrumentSearchRequest = InstrumentSearchRequest
export type ProtocolInstrumentSearchResult = InstrumentSearchData
export type ProtocolFootprintRequest = FootprintRequest
export type ProtocolFootprintData = GeneratedFootprintData
export type ProtocolMarketModel = MarketModel
export type ProtocolKLinePeriod = KLinePeriod
export type ProtocolKLineAdjustment = KLineAdjustment

/** 协议传输接口：实现者负责 URL、信封与错误映射，业务层只调用这些方法。 */
export interface MarketDataTransport {
  fetchFootprintRange?(
    request: ProtocolFootprintRequest,
    signal?: AbortSignal,
  ): Promise<ProtocolFootprintData>
  probe(sourceId: string, signal?: AbortSignal): Promise<ProtocolSourceProbe>
  searchInstruments(
    request: ProtocolInstrumentSearchRequest,
    signal?: AbortSignal,
  ): Promise<ProtocolInstrumentSearchResult>
  fetchBars(request: ProtocolBarRequest, signal?: AbortSignal): Promise<ProtocolBarSeries>
  fetchTradingCalendar?(
    request: ProtocolTradingCalendarRequest,
    signal?: AbortSignal,
  ): Promise<ProtocolTradingCalendar>
  fetchTimeShare(
    request: ProtocolTimeShareRequest,
    signal?: AbortSignal,
  ): Promise<ProtocolTimeShareSeries>
  fetchTimeShareRange?(
    request: ProtocolTimeShareRangeRequest,
    signal?: AbortSignal,
  ): Promise<ProtocolTimeShareRangeSeries>
}
