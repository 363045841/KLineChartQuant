/**
 * 由 /protocol/v2/protocol.schema.json 生成，禁止手改。
 * 重新生成：pnpm protocol:generate
 */

export type ProtocolVersion = '2'
export type InstrumentType =
  'stock' | 'index' | 'fund' | 'etf' | 'future' | 'option' | 'forex' | 'crypto' | 'unknown'
export type BarAggregation = 'original' | 'utc' | 'ny-close'
export type KLinePeriod = '1' | '5' | '15' | '30' | '60' | '240' | 'D' | 'W' | 'M' | '3M' | '12M'
export type KLineAdjustment = 'qfq' | 'hfq' | 'splits' | 'none'
export type VolumeUnit = 'share' | 'lot' | 'contract' | 'baseAsset' | 'tickVolume'
export type OlderDataStatus = 'available' | 'exhausted' | 'unknown'
export type MarketDataStatus = 'online' | 'degraded' | 'offline'
export type StreamStatus = 'live' | 'market-closed' | 'no-data' | 'upstream-error'
export type StreamErrorCode =
  | 'bad-request'
  | 'unsupported-capability'
  | 'unknown-instrument'
  | 'upstream-unavailable'
  | 'protocol'
  | 'internal'
export type ProtocolErrorCode =
  | 'INVALID_REQUEST'
  | 'UNSUPPORTED_CAPABILITY'
  | 'INSTRUMENT_NOT_FOUND'
  | 'UPSTREAM_UNAVAILABLE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN'
  | 'INTERNAL'
  | 'RATE_LIMITED'
  | 'ACCESS_DENIED'
  | 'ARCHIVE_UNAVAILABLE'
  | 'REPLAY_GAP'
  | 'TRADE_GAP'
  | 'RESOURCE_EXHAUSTED'
  | 'NOT_FOUND'
  | 'STREAM_CAPACITY'
export type StreamFrame =
  HelloFrame | SnapshotFrame | BarFrame | QuoteFrame | StatusFrame | PingFrame | ErrorFrame

export interface KCQMarketDataProtocolV2 {
  ProtocolVersion: ProtocolVersion
  InstrumentType: InstrumentType
  BarAggregation: BarAggregation
  KLinePeriod: KLinePeriod
  KLineAdjustment: KLineAdjustment
  VolumeUnit: VolumeUnit
  OlderDataStatus: OlderDataStatus
  MarketDataStatus: MarketDataStatus
  StreamStatus: StreamStatus
  StreamErrorCode: StreamErrorCode
  ProtocolErrorCode: ProtocolErrorCode
  ProviderRef: ProviderRef
  DayBoundary: DayBoundary
  SessionRange: SessionRange
  MarketModel: MarketModel
  BarCapability: BarCapability
  TimeShareRangeCapability: TimeShareRangeCapability
  FootprintCapability: FootprintCapability
  InstrumentCapabilities: InstrumentCapabilities
  SourceCapabilities: SourceCapabilities
  ProbeData: ProbeData
  InstrumentDescriptor: InstrumentDescriptor
  InstrumentReference: InstrumentReference
  InstrumentSearchRequest: InstrumentSearchRequest
  InstrumentSearchData: InstrumentSearchData
  Bar: Bar
  BarsRequest: BarsRequest
  BarsData: BarsData
  TradingCalendarRequest: TradingCalendarRequest
  TradingCalendarData: TradingCalendarData
  TimeShareRequest: TimeShareRequest
  TimeShareItem: TimeShareItem
  TimeShareData: TimeShareData
  TimeShareRangeRequest: TimeShareRangeRequest
  TimeShareDay: TimeShareDay
  TimeShareRangeData: TimeShareRangeData
  FootprintRange: FootprintRange
  FootprintRequest: FootprintRequest
  FootprintCell: FootprintCell
  FootprintBar: FootprintBar
  FootprintData: FootprintData
  ErrorBody: ErrorBody
  SuccessEnvelope: SuccessEnvelope
  ErrorEnvelope: ErrorEnvelope
  StreamBar: StreamBar
  StreamQuote: StreamQuote
  HelloFrame: HelloFrame
  SnapshotFrame: SnapshotFrame
  BarFrame: BarFrame
  QuoteFrame: QuoteFrame
  StatusFrame: StatusFrame
  PingFrame: PingFrame
  ErrorFrame: ErrorFrame
  StreamFrame: StreamFrame
}
export interface ProviderRef {
  [k: string]: string | number | boolean
}
export interface DayBoundary {
  /**
   * 交易日边界时刻（HH:mm）。
   */
  time: string
  /**
   * IANA 时区名称，例如 America/New_York。
   */
  zone: string
}
export interface SessionRange {
  open: number
  close: number
}
export interface MarketModel {
  id: string
  timeZone: string
  dayBoundary: DayBoundary
  /**
   * @minItems 1
   */
  sessions: [SessionRange, ...SessionRange[]]
  slotMinutes: number
  defaultAggregation: BarAggregation
  /**
   * @minItems 1
   */
  supportedAggregations: [BarAggregation, ...BarAggregation[]]
  pageLimit: number
  tradingDays: number[]
}
export interface BarCapability {
  /**
   * @minItems 1
   */
  periods: [KLinePeriod, ...KLinePeriod[]]
  /**
   * @minItems 1
   */
  adjustments: [KLineAdjustment, ...KLineAdjustment[]]
  maxBarsPerRequest?: number
}
export interface TimeShareRangeCapability {
  maxTradingDays: number
}
export interface FootprintCapability {
  history: boolean
  live: boolean
}
export interface InstrumentCapabilities {
  bars: BarCapability
  tradingCalendar: boolean
  timeShare: boolean
  timeShareRange?: TimeShareRangeCapability
  footprint?: FootprintCapability
}
export interface SourceCapabilities {
  /**
   * @minItems 1
   */
  instrumentTypes: [InstrumentType, ...InstrumentType[]]
  bars?: BarCapability
  /**
   * @minItems 1
   */
  aggregations: [BarAggregation, ...BarAggregation[]]
  liveBars: boolean
  timeShare: boolean
  timeShareRange?: TimeShareRangeCapability
  footprint?: FootprintCapability
}
export interface ProbeData {
  protocolVersion: ProtocolVersion
  status: MarketDataStatus
  /**
   * 探测时间戳（毫秒）。
   */
  checkedAt: number
  message?: string
  /**
   * @minItems 1
   */
  marketModels: [MarketModel, ...MarketModel[]]
  capabilities: SourceCapabilities
}
export interface InstrumentDescriptor {
  id: string
  sourceId: string
  symbol: string
  name: string
  instrumentType: InstrumentType
  exchange: string
  marketModelId: string
  currency?: string
  tickSize?: number
  lotSize?: number
  volumeUnit?: VolumeUnit
  providerRef: ProviderRef
  capabilities: InstrumentCapabilities
}
export interface InstrumentReference {
  id: string
  providerRef: ProviderRef
}
export interface InstrumentSearchRequest {
  sourceId: string
  keyword: string
  limit: number
  instrumentTypes?: InstrumentType[]
}
export interface InstrumentSearchData {
  items: InstrumentDescriptor[]
}
export interface Bar {
  /**
   * K 线起始时间，UTC 毫秒戳。
   */
  timestamp: number
  open: number
  high: number
  low: number
  close: number
  volume?: number
  turnover?: number
  amplitude?: number
  changePercent?: number
  changeAmount?: number
  turnoverRate?: number
}
export interface BarsRequest {
  sourceId: string
  instrument: InstrumentReference
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  limit: number
  /**
   * 分页上界，不含该时间戳；省略表示取最新一页。
   */
  beforeTimestamp?: number
}
export interface BarsData {
  items: Bar[]
  olderData: OlderDataStatus
}
export interface TradingCalendarRequest {
  sourceId: string
  instrument: InstrumentReference
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  anchorTimestamp: number
  count: number
}
export interface TradingCalendarData {
  futureTimestamps: number[]
}
export interface TimeShareRequest {
  sourceId: string
  instrument: InstrumentReference
  /**
   * 品种交易时区内的 YYYY-MM-DD 交易日。
   */
  tradingDate: string
}
export interface TimeShareItem {
  timestamp: number
  price: number
  average: number
  volume?: number
  amount?: number
}
export interface TimeShareData {
  preClose: number | null
  items: TimeShareItem[]
}
export interface TimeShareRangeRequest {
  sourceId: string
  instrument: InstrumentReference
  endTradingDate: string
  days: number
}
export interface TimeShareDay {
  tradingDate: string
  preClose: number | null
  items: TimeShareItem[]
}
export interface TimeShareRangeData {
  days: TimeShareDay[]
  olderData: OlderDataStatus
}
export interface FootprintRange {
  from: number
  to: number
}
export interface FootprintRequest {
  sourceId: string
  instrument: InstrumentReference
  rowSize: string
  /**
   * @minItems 1
   */
  ranges: [FootprintRange, ...FootprintRange[]]
}
export interface FootprintCell {
  /**
   * 价格档位索引（十进制整数字符串）
   */
  tier: string
  price: string
  bid: string
  ask: string
  bidTurnover: string
  askTurnover: string
}
export interface FootprintBar {
  timestamp: number
  cells: FootprintCell[]
}
export interface FootprintData {
  bars: FootprintBar[]
}
export interface ErrorBody {
  code: ProtocolErrorCode
  message: string
  retryable?: boolean
  retryAfterMs?: number
}
export interface SuccessEnvelope {
  data: any
  requestId: string
}
export interface ErrorEnvelope {
  error: ErrorBody
  requestId: string
}
export interface StreamBar {
  timestamp: number
  open: number
  high: number
  low: number
  close: number
  volume?: number
  turnover?: number
}
export interface StreamQuote {
  last: number
  prevClose: number
  timestamp: number
}
export interface HelloFrame {
  type: 'hello'
  seq: number
  ts: number
  instruments: string[]
  snapshotSize: number
  period?: KLinePeriod
  adjustment?: KLineAdjustment
  aggregation?: BarAggregation
}
export interface SnapshotFrame {
  type: 'snapshot'
  seq: number
  ts: number
  instrumentId: string
  bars: StreamBar[]
}
export interface BarFrame {
  type: 'bar'
  seq: number
  ts: number
  instrumentId: string
  state: 'forming' | 'closed'
  bar: StreamBar
}
export interface QuoteFrame {
  type: 'quote'
  seq: number
  ts: number
  instrumentId: string
  quote: StreamQuote
}
export interface StatusFrame {
  type: 'status'
  seq: number
  ts: number
  instrumentId: string
  status: StreamStatus
  detail?: string
}
export interface PingFrame {
  type: 'ping'
  seq: number
  ts: number
}
export interface ErrorFrame {
  type: 'error'
  seq: number
  ts: number
  code: StreamErrorCode
  message: string
  retryable: boolean
  instrumentId?: string
}

/** 运行时类型守卫由 protocol/v2/protocol.schema.json 生成，禁止手改。 */

function isRecord(value: unknown): value is Record<string, unknown> {

  return typeof value === 'object' && value !== null && !Array.isArray(value)

}



const PATTERN_0 = new RegExp("^([01]?[0-9]|2[0-3]):[0-5][0-9]$")
const PATTERN_1 = new RegExp("^\\d{4}-\\d{2}-\\d{2}$")
const PATTERN_2 = new RegExp("^-?[0-9]+$")

export function isProtocolVersion(value: unknown): value is ProtocolVersion {
  return value === "2"
}

export function isInstrumentType(value: unknown): value is InstrumentType {
  return value === "stock" || value === "index" || value === "fund" || value === "etf" || value === "future" || value === "option" || value === "forex" || value === "crypto" || value === "unknown"
}

export function isBarAggregation(value: unknown): value is BarAggregation {
  return value === "original" || value === "utc" || value === "ny-close"
}

export function isKLinePeriod(value: unknown): value is KLinePeriod {
  return value === "1" || value === "5" || value === "15" || value === "30" || value === "60" || value === "240" || value === "D" || value === "W" || value === "M" || value === "3M" || value === "12M"
}

export function isKLineAdjustment(value: unknown): value is KLineAdjustment {
  return value === "qfq" || value === "hfq" || value === "splits" || value === "none"
}

export function isVolumeUnit(value: unknown): value is VolumeUnit {
  return value === "share" || value === "lot" || value === "contract" || value === "baseAsset" || value === "tickVolume"
}

export function isOlderDataStatus(value: unknown): value is OlderDataStatus {
  return value === "available" || value === "exhausted" || value === "unknown"
}

export function isMarketDataStatus(value: unknown): value is MarketDataStatus {
  return value === "online" || value === "degraded" || value === "offline"
}

export function isStreamStatus(value: unknown): value is StreamStatus {
  return value === "live" || value === "market-closed" || value === "no-data" || value === "upstream-error"
}

export function isStreamErrorCode(value: unknown): value is StreamErrorCode {
  return value === "bad-request" || value === "unsupported-capability" || value === "unknown-instrument" || value === "upstream-unavailable" || value === "protocol" || value === "internal"
}

export function isProtocolErrorCode(value: unknown): value is ProtocolErrorCode {
  return value === "INVALID_REQUEST" || value === "UNSUPPORTED_CAPABILITY" || value === "INSTRUMENT_NOT_FOUND" || value === "UPSTREAM_UNAVAILABLE" || value === "TIMEOUT" || value === "ABORTED" || value === "INVALID_RESPONSE" || value === "UNKNOWN" || value === "INTERNAL" || value === "RATE_LIMITED" || value === "ACCESS_DENIED" || value === "ARCHIVE_UNAVAILABLE" || value === "REPLAY_GAP" || value === "TRADE_GAP" || value === "RESOURCE_EXHAUSTED" || value === "NOT_FOUND" || value === "STREAM_CAPACITY"
}

export function isProviderRef(value: unknown): value is ProviderRef {
  if (!isRecord(value)) return false
  if (!Object.values(value).every((item) => ((typeof item === 'string') || (typeof item === 'number' && Number.isFinite(item)) || typeof item === 'boolean'))) return false
  return true
}

export function isDayBoundary(value: unknown): value is DayBoundary {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "time" || key === "zone")) return false
  if (!Object.hasOwn(value, "time")) return false
  if (!Object.hasOwn(value, "zone")) return false
  if (!((typeof value["time"] === 'string' && PATTERN_0.test(value["time"])))) return false
  if (!((typeof value["zone"] === 'string' && value["zone"].length >= 1))) return false
  return true
}

export function isSessionRange(value: unknown): value is SessionRange {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "open" || key === "close")) return false
  if (!Object.hasOwn(value, "open")) return false
  if (!Object.hasOwn(value, "close")) return false
  if (!((typeof value["open"] === 'number' && Number.isFinite(value["open"]) && Number.isInteger(value["open"]) && value["open"] >= 0 && value["open"] <= 1440))) return false
  if (!((typeof value["close"] === 'number' && Number.isFinite(value["close"]) && Number.isInteger(value["close"]) && value["close"] >= 0 && value["close"] <= 1440))) return false
  return true
}

export function isMarketModel(value: unknown): value is MarketModel {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "id" || key === "timeZone" || key === "dayBoundary" || key === "sessions" || key === "slotMinutes" || key === "defaultAggregation" || key === "supportedAggregations" || key === "pageLimit" || key === "tradingDays")) return false
  if (!Object.hasOwn(value, "id")) return false
  if (!Object.hasOwn(value, "timeZone")) return false
  if (!Object.hasOwn(value, "dayBoundary")) return false
  if (!Object.hasOwn(value, "sessions")) return false
  if (!Object.hasOwn(value, "slotMinutes")) return false
  if (!Object.hasOwn(value, "defaultAggregation")) return false
  if (!Object.hasOwn(value, "supportedAggregations")) return false
  if (!Object.hasOwn(value, "pageLimit")) return false
  if (!Object.hasOwn(value, "tradingDays")) return false
  if (!((typeof value["id"] === 'string' && value["id"].length >= 1))) return false
  if (!((typeof value["timeZone"] === 'string' && value["timeZone"].length >= 1))) return false
  if (!(isDayBoundary(value["dayBoundary"]))) return false
  if (!((Array.isArray(value["sessions"]) && value["sessions"].length >= 1 && value["sessions"].every((item) => isSessionRange(item))))) return false
  if (!((typeof value["slotMinutes"] === 'number' && Number.isFinite(value["slotMinutes"]) && Number.isInteger(value["slotMinutes"]) && value["slotMinutes"] >= 1))) return false
  if (!(isBarAggregation(value["defaultAggregation"]))) return false
  if (!((Array.isArray(value["supportedAggregations"]) && value["supportedAggregations"].length >= 1 && new Set(value["supportedAggregations"]).size === value["supportedAggregations"].length && value["supportedAggregations"].every((item) => isBarAggregation(item))))) return false
  if (!((typeof value["pageLimit"] === 'number' && Number.isFinite(value["pageLimit"]) && Number.isInteger(value["pageLimit"]) && value["pageLimit"] >= 1))) return false
  if (!((Array.isArray(value["tradingDays"]) && new Set(value["tradingDays"]).size === value["tradingDays"].length && value["tradingDays"].every((item) => (typeof item === 'number' && Number.isFinite(item) && Number.isInteger(item) && item >= 0 && item <= 6))))) return false
  return true
}

export function isBarCapability(value: unknown): value is BarCapability {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "periods" || key === "adjustments" || key === "maxBarsPerRequest")) return false
  if (!Object.hasOwn(value, "periods")) return false
  if (!Object.hasOwn(value, "adjustments")) return false
  if (!((Array.isArray(value["periods"]) && value["periods"].length >= 1 && value["periods"].every((item) => isKLinePeriod(item))))) return false
  if (!((Array.isArray(value["adjustments"]) && value["adjustments"].length >= 1 && value["adjustments"].every((item) => isKLineAdjustment(item))))) return false
  if (value["maxBarsPerRequest"] !== undefined && !((typeof value["maxBarsPerRequest"] === 'number' && Number.isFinite(value["maxBarsPerRequest"]) && Number.isInteger(value["maxBarsPerRequest"]) && value["maxBarsPerRequest"] >= 1))) return false
  return true
}

export function isTimeShareRangeCapability(value: unknown): value is TimeShareRangeCapability {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "maxTradingDays")) return false
  if (!Object.hasOwn(value, "maxTradingDays")) return false
  if (!((typeof value["maxTradingDays"] === 'number' && Number.isFinite(value["maxTradingDays"]) && Number.isInteger(value["maxTradingDays"]) && value["maxTradingDays"] >= 1))) return false
  return true
}

export function isFootprintCapability(value: unknown): value is FootprintCapability {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "history" || key === "live")) return false
  if (!Object.hasOwn(value, "history")) return false
  if (!Object.hasOwn(value, "live")) return false
  if (!(typeof value["history"] === 'boolean')) return false
  if (!(typeof value["live"] === 'boolean')) return false
  return true
}

export function isInstrumentCapabilities(value: unknown): value is InstrumentCapabilities {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "bars" || key === "tradingCalendar" || key === "timeShare" || key === "timeShareRange" || key === "footprint")) return false
  if (!Object.hasOwn(value, "bars")) return false
  if (!Object.hasOwn(value, "tradingCalendar")) return false
  if (!Object.hasOwn(value, "timeShare")) return false
  if (!(isBarCapability(value["bars"]))) return false
  if (!(typeof value["tradingCalendar"] === 'boolean')) return false
  if (!(typeof value["timeShare"] === 'boolean')) return false
  if (value["timeShareRange"] !== undefined && !(isTimeShareRangeCapability(value["timeShareRange"]))) return false
  if (value["footprint"] !== undefined && !(isFootprintCapability(value["footprint"]))) return false
  return true
}

export function isSourceCapabilities(value: unknown): value is SourceCapabilities {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "instrumentTypes" || key === "bars" || key === "aggregations" || key === "liveBars" || key === "timeShare" || key === "timeShareRange" || key === "footprint")) return false
  if (!Object.hasOwn(value, "instrumentTypes")) return false
  if (!Object.hasOwn(value, "aggregations")) return false
  if (!Object.hasOwn(value, "liveBars")) return false
  if (!Object.hasOwn(value, "timeShare")) return false
  if (!((Array.isArray(value["instrumentTypes"]) && value["instrumentTypes"].length >= 1 && value["instrumentTypes"].every((item) => isInstrumentType(item))))) return false
  if (value["bars"] !== undefined && !(isBarCapability(value["bars"]))) return false
  if (!((Array.isArray(value["aggregations"]) && value["aggregations"].length >= 1 && new Set(value["aggregations"]).size === value["aggregations"].length && value["aggregations"].every((item) => isBarAggregation(item))))) return false
  if (!(typeof value["liveBars"] === 'boolean')) return false
  if (!(typeof value["timeShare"] === 'boolean')) return false
  if (value["timeShareRange"] !== undefined && !(isTimeShareRangeCapability(value["timeShareRange"]))) return false
  if (value["footprint"] !== undefined && !(isFootprintCapability(value["footprint"]))) return false
  return true
}

export function isProbeData(value: unknown): value is ProbeData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "protocolVersion" || key === "status" || key === "checkedAt" || key === "message" || key === "marketModels" || key === "capabilities")) return false
  if (!Object.hasOwn(value, "protocolVersion")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!Object.hasOwn(value, "checkedAt")) return false
  if (!Object.hasOwn(value, "marketModels")) return false
  if (!Object.hasOwn(value, "capabilities")) return false
  if (!(isProtocolVersion(value["protocolVersion"]))) return false
  if (!(isMarketDataStatus(value["status"]))) return false
  if (!((typeof value["checkedAt"] === 'number' && Number.isFinite(value["checkedAt"]) && Number.isInteger(value["checkedAt"])))) return false
  if (value["message"] !== undefined && !((typeof value["message"] === 'string'))) return false
  if (!((Array.isArray(value["marketModels"]) && value["marketModels"].length >= 1 && value["marketModels"].every((item) => isMarketModel(item))))) return false
  if (!(isSourceCapabilities(value["capabilities"]))) return false
  return true
}

export function isInstrumentDescriptor(value: unknown): value is InstrumentDescriptor {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "id" || key === "sourceId" || key === "symbol" || key === "name" || key === "instrumentType" || key === "exchange" || key === "marketModelId" || key === "currency" || key === "tickSize" || key === "lotSize" || key === "volumeUnit" || key === "providerRef" || key === "capabilities")) return false
  if (!Object.hasOwn(value, "id")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "symbol")) return false
  if (!Object.hasOwn(value, "name")) return false
  if (!Object.hasOwn(value, "instrumentType")) return false
  if (!Object.hasOwn(value, "exchange")) return false
  if (!Object.hasOwn(value, "marketModelId")) return false
  if (!Object.hasOwn(value, "providerRef")) return false
  if (!Object.hasOwn(value, "capabilities")) return false
  if (!((typeof value["id"] === 'string' && value["id"].length >= 1))) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!((typeof value["symbol"] === 'string' && value["symbol"].length >= 1))) return false
  if (!((typeof value["name"] === 'string'))) return false
  if (!(isInstrumentType(value["instrumentType"]))) return false
  if (!((typeof value["exchange"] === 'string'))) return false
  if (!((typeof value["marketModelId"] === 'string' && value["marketModelId"].length >= 1))) return false
  if (value["currency"] !== undefined && !((typeof value["currency"] === 'string'))) return false
  if (value["tickSize"] !== undefined && !((typeof value["tickSize"] === 'number' && Number.isFinite(value["tickSize"]) && value["tickSize"] >= 0))) return false
  if (value["lotSize"] !== undefined && !((typeof value["lotSize"] === 'number' && Number.isFinite(value["lotSize"]) && value["lotSize"] >= 0))) return false
  if (value["volumeUnit"] !== undefined && !(isVolumeUnit(value["volumeUnit"]))) return false
  if (!(isProviderRef(value["providerRef"]))) return false
  if (!(isInstrumentCapabilities(value["capabilities"]))) return false
  return true
}

export function isInstrumentReference(value: unknown): value is InstrumentReference {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "id" || key === "providerRef")) return false
  if (!Object.hasOwn(value, "id")) return false
  if (!Object.hasOwn(value, "providerRef")) return false
  if (!((typeof value["id"] === 'string' && value["id"].length >= 1))) return false
  if (!(isProviderRef(value["providerRef"]))) return false
  return true
}

export function isInstrumentSearchRequest(value: unknown): value is InstrumentSearchRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "sourceId" || key === "keyword" || key === "limit" || key === "instrumentTypes")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "keyword")) return false
  if (!Object.hasOwn(value, "limit")) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!((typeof value["keyword"] === 'string'))) return false
  if (!((typeof value["limit"] === 'number' && Number.isFinite(value["limit"]) && Number.isInteger(value["limit"]) && value["limit"] >= 1))) return false
  if (value["instrumentTypes"] !== undefined && !((Array.isArray(value["instrumentTypes"]) && value["instrumentTypes"].every((item) => isInstrumentType(item))))) return false
  return true
}

export function isInstrumentSearchData(value: unknown): value is InstrumentSearchData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "items")) return false
  if (!Object.hasOwn(value, "items")) return false
  if (!((Array.isArray(value["items"]) && value["items"].every((item) => isInstrumentDescriptor(item))))) return false
  return true
}

export function isBar(value: unknown): value is Bar {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "timestamp" || key === "open" || key === "high" || key === "low" || key === "close" || key === "volume" || key === "turnover" || key === "amplitude" || key === "changePercent" || key === "changeAmount" || key === "turnoverRate")) return false
  if (!Object.hasOwn(value, "timestamp")) return false
  if (!Object.hasOwn(value, "open")) return false
  if (!Object.hasOwn(value, "high")) return false
  if (!Object.hasOwn(value, "low")) return false
  if (!Object.hasOwn(value, "close")) return false
  if (!((typeof value["timestamp"] === 'number' && Number.isFinite(value["timestamp"]) && Number.isInteger(value["timestamp"])))) return false
  if (!((typeof value["open"] === 'number' && Number.isFinite(value["open"])))) return false
  if (!((typeof value["high"] === 'number' && Number.isFinite(value["high"])))) return false
  if (!((typeof value["low"] === 'number' && Number.isFinite(value["low"])))) return false
  if (!((typeof value["close"] === 'number' && Number.isFinite(value["close"])))) return false
  if (value["volume"] !== undefined && !((typeof value["volume"] === 'number' && Number.isFinite(value["volume"])))) return false
  if (value["turnover"] !== undefined && !((typeof value["turnover"] === 'number' && Number.isFinite(value["turnover"])))) return false
  if (value["amplitude"] !== undefined && !((typeof value["amplitude"] === 'number' && Number.isFinite(value["amplitude"])))) return false
  if (value["changePercent"] !== undefined && !((typeof value["changePercent"] === 'number' && Number.isFinite(value["changePercent"])))) return false
  if (value["changeAmount"] !== undefined && !((typeof value["changeAmount"] === 'number' && Number.isFinite(value["changeAmount"])))) return false
  if (value["turnoverRate"] !== undefined && !((typeof value["turnoverRate"] === 'number' && Number.isFinite(value["turnoverRate"])))) return false
  return true
}

export function isBarsRequest(value: unknown): value is BarsRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "sourceId" || key === "instrument" || key === "period" || key === "adjustment" || key === "aggregation" || key === "limit" || key === "beforeTimestamp")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "instrument")) return false
  if (!Object.hasOwn(value, "period")) return false
  if (!Object.hasOwn(value, "adjustment")) return false
  if (!Object.hasOwn(value, "aggregation")) return false
  if (!Object.hasOwn(value, "limit")) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!(isInstrumentReference(value["instrument"]))) return false
  if (!(isKLinePeriod(value["period"]))) return false
  if (!(isKLineAdjustment(value["adjustment"]))) return false
  if (!(isBarAggregation(value["aggregation"]))) return false
  if (!((typeof value["limit"] === 'number' && Number.isFinite(value["limit"]) && Number.isInteger(value["limit"]) && value["limit"] >= 1))) return false
  if (value["beforeTimestamp"] !== undefined && !((typeof value["beforeTimestamp"] === 'number' && Number.isFinite(value["beforeTimestamp"]) && Number.isInteger(value["beforeTimestamp"]) && value["beforeTimestamp"] >= 0))) return false
  return true
}

export function isBarsData(value: unknown): value is BarsData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "items" || key === "olderData")) return false
  if (!Object.hasOwn(value, "items")) return false
  if (!Object.hasOwn(value, "olderData")) return false
  if (!((Array.isArray(value["items"]) && value["items"].every((item) => isBar(item))))) return false
  if (!(isOlderDataStatus(value["olderData"]))) return false
  return true
}

export function isTradingCalendarRequest(value: unknown): value is TradingCalendarRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "sourceId" || key === "instrument" || key === "period" || key === "adjustment" || key === "aggregation" || key === "anchorTimestamp" || key === "count")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "instrument")) return false
  if (!Object.hasOwn(value, "period")) return false
  if (!Object.hasOwn(value, "adjustment")) return false
  if (!Object.hasOwn(value, "aggregation")) return false
  if (!Object.hasOwn(value, "anchorTimestamp")) return false
  if (!Object.hasOwn(value, "count")) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!(isInstrumentReference(value["instrument"]))) return false
  if (!(isKLinePeriod(value["period"]))) return false
  if (!(isKLineAdjustment(value["adjustment"]))) return false
  if (!(isBarAggregation(value["aggregation"]))) return false
  if (!((typeof value["anchorTimestamp"] === 'number' && Number.isFinite(value["anchorTimestamp"]) && Number.isInteger(value["anchorTimestamp"]) && value["anchorTimestamp"] >= 0))) return false
  if (!((typeof value["count"] === 'number' && Number.isFinite(value["count"]) && Number.isInteger(value["count"]) && value["count"] >= 1))) return false
  return true
}

export function isTradingCalendarData(value: unknown): value is TradingCalendarData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "futureTimestamps")) return false
  if (!Object.hasOwn(value, "futureTimestamps")) return false
  if (!((Array.isArray(value["futureTimestamps"]) && value["futureTimestamps"].every((item) => (typeof item === 'number' && Number.isFinite(item) && Number.isInteger(item)))))) return false
  return true
}

export function isTimeShareRequest(value: unknown): value is TimeShareRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "sourceId" || key === "instrument" || key === "tradingDate")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "instrument")) return false
  if (!Object.hasOwn(value, "tradingDate")) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!(isInstrumentReference(value["instrument"]))) return false
  if (!((typeof value["tradingDate"] === 'string' && PATTERN_1.test(value["tradingDate"])))) return false
  return true
}

export function isTimeShareItem(value: unknown): value is TimeShareItem {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "timestamp" || key === "price" || key === "average" || key === "volume" || key === "amount")) return false
  if (!Object.hasOwn(value, "timestamp")) return false
  if (!Object.hasOwn(value, "price")) return false
  if (!Object.hasOwn(value, "average")) return false
  if (!((typeof value["timestamp"] === 'number' && Number.isFinite(value["timestamp"]) && Number.isInteger(value["timestamp"])))) return false
  if (!((typeof value["price"] === 'number' && Number.isFinite(value["price"])))) return false
  if (!((typeof value["average"] === 'number' && Number.isFinite(value["average"])))) return false
  if (value["volume"] !== undefined && !((typeof value["volume"] === 'number' && Number.isFinite(value["volume"])))) return false
  if (value["amount"] !== undefined && !((typeof value["amount"] === 'number' && Number.isFinite(value["amount"])))) return false
  return true
}

export function isTimeShareData(value: unknown): value is TimeShareData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "preClose" || key === "items")) return false
  if (!Object.hasOwn(value, "preClose")) return false
  if (!Object.hasOwn(value, "items")) return false
  if (!(((typeof value["preClose"] === 'number' && Number.isFinite(value["preClose"])) || value["preClose"] === null))) return false
  if (!((Array.isArray(value["items"]) && value["items"].every((item) => isTimeShareItem(item))))) return false
  return true
}

export function isTimeShareRangeRequest(value: unknown): value is TimeShareRangeRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "sourceId" || key === "instrument" || key === "endTradingDate" || key === "days")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "instrument")) return false
  if (!Object.hasOwn(value, "endTradingDate")) return false
  if (!Object.hasOwn(value, "days")) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!(isInstrumentReference(value["instrument"]))) return false
  if (!((typeof value["endTradingDate"] === 'string' && PATTERN_1.test(value["endTradingDate"])))) return false
  if (!((typeof value["days"] === 'number' && Number.isFinite(value["days"]) && Number.isInteger(value["days"]) && value["days"] >= 1))) return false
  return true
}

export function isTimeShareDay(value: unknown): value is TimeShareDay {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "tradingDate" || key === "preClose" || key === "items")) return false
  if (!Object.hasOwn(value, "tradingDate")) return false
  if (!Object.hasOwn(value, "preClose")) return false
  if (!Object.hasOwn(value, "items")) return false
  if (!((typeof value["tradingDate"] === 'string' && PATTERN_1.test(value["tradingDate"])))) return false
  if (!(((typeof value["preClose"] === 'number' && Number.isFinite(value["preClose"])) || value["preClose"] === null))) return false
  if (!((Array.isArray(value["items"]) && value["items"].every((item) => isTimeShareItem(item))))) return false
  return true
}

export function isTimeShareRangeData(value: unknown): value is TimeShareRangeData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "days" || key === "olderData")) return false
  if (!Object.hasOwn(value, "days")) return false
  if (!Object.hasOwn(value, "olderData")) return false
  if (!((Array.isArray(value["days"]) && value["days"].every((item) => isTimeShareDay(item))))) return false
  if (!(isOlderDataStatus(value["olderData"]))) return false
  return true
}

export function isFootprintRange(value: unknown): value is FootprintRange {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "from" || key === "to")) return false
  if (!Object.hasOwn(value, "from")) return false
  if (!Object.hasOwn(value, "to")) return false
  if (!((typeof value["from"] === 'number' && Number.isFinite(value["from"]) && Number.isInteger(value["from"])))) return false
  if (!((typeof value["to"] === 'number' && Number.isFinite(value["to"]) && Number.isInteger(value["to"])))) return false
  return true
}

export function isFootprintRequest(value: unknown): value is FootprintRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "sourceId" || key === "instrument" || key === "rowSize" || key === "ranges")) return false
  if (!Object.hasOwn(value, "sourceId")) return false
  if (!Object.hasOwn(value, "instrument")) return false
  if (!Object.hasOwn(value, "rowSize")) return false
  if (!Object.hasOwn(value, "ranges")) return false
  if (!((typeof value["sourceId"] === 'string' && value["sourceId"].length >= 1))) return false
  if (!(isInstrumentReference(value["instrument"]))) return false
  if (!((typeof value["rowSize"] === 'string' && value["rowSize"].length >= 1))) return false
  if (!((Array.isArray(value["ranges"]) && value["ranges"].length >= 1 && value["ranges"].every((item) => isFootprintRange(item))))) return false
  return true
}

export function isFootprintCell(value: unknown): value is FootprintCell {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "tier" || key === "price" || key === "bid" || key === "ask" || key === "bidTurnover" || key === "askTurnover")) return false
  if (!Object.hasOwn(value, "tier")) return false
  if (!Object.hasOwn(value, "price")) return false
  if (!Object.hasOwn(value, "bid")) return false
  if (!Object.hasOwn(value, "ask")) return false
  if (!Object.hasOwn(value, "bidTurnover")) return false
  if (!Object.hasOwn(value, "askTurnover")) return false
  if (!((typeof value["tier"] === 'string' && PATTERN_2.test(value["tier"])))) return false
  if (!((typeof value["price"] === 'string' && value["price"].length >= 1))) return false
  if (!((typeof value["bid"] === 'string' && value["bid"].length >= 1))) return false
  if (!((typeof value["ask"] === 'string' && value["ask"].length >= 1))) return false
  if (!((typeof value["bidTurnover"] === 'string' && value["bidTurnover"].length >= 1))) return false
  if (!((typeof value["askTurnover"] === 'string' && value["askTurnover"].length >= 1))) return false
  return true
}

export function isFootprintBar(value: unknown): value is FootprintBar {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "timestamp" || key === "cells")) return false
  if (!Object.hasOwn(value, "timestamp")) return false
  if (!Object.hasOwn(value, "cells")) return false
  if (!((typeof value["timestamp"] === 'number' && Number.isFinite(value["timestamp"]) && Number.isInteger(value["timestamp"])))) return false
  if (!((Array.isArray(value["cells"]) && value["cells"].every((item) => isFootprintCell(item))))) return false
  return true
}

export function isFootprintData(value: unknown): value is FootprintData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "bars")) return false
  if (!Object.hasOwn(value, "bars")) return false
  if (!((Array.isArray(value["bars"]) && value["bars"].every((item) => isFootprintBar(item))))) return false
  return true
}

export function isErrorBody(value: unknown): value is ErrorBody {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "code" || key === "message" || key === "retryable" || key === "retryAfterMs")) return false
  if (!Object.hasOwn(value, "code")) return false
  if (!Object.hasOwn(value, "message")) return false
  if (!(isProtocolErrorCode(value["code"]))) return false
  if (!((typeof value["message"] === 'string'))) return false
  if (value["retryable"] !== undefined && !(typeof value["retryable"] === 'boolean')) return false
  if (value["retryAfterMs"] !== undefined && !((typeof value["retryAfterMs"] === 'number' && Number.isFinite(value["retryAfterMs"]) && Number.isInteger(value["retryAfterMs"]) && value["retryAfterMs"] >= 0))) return false
  return true
}

export function isSuccessEnvelope(value: unknown): value is SuccessEnvelope {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "data" || key === "requestId")) return false
  if (!Object.hasOwn(value, "data")) return false
  if (!Object.hasOwn(value, "requestId")) return false
  if (!((typeof value["requestId"] === 'string'))) return false
  return true
}

export function isErrorEnvelope(value: unknown): value is ErrorEnvelope {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "error" || key === "requestId")) return false
  if (!Object.hasOwn(value, "error")) return false
  if (!Object.hasOwn(value, "requestId")) return false
  if (!(isErrorBody(value["error"]))) return false
  if (!((typeof value["requestId"] === 'string'))) return false
  return true
}

export function isStreamBar(value: unknown): value is StreamBar {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "timestamp" || key === "open" || key === "high" || key === "low" || key === "close" || key === "volume" || key === "turnover")) return false
  if (!Object.hasOwn(value, "timestamp")) return false
  if (!Object.hasOwn(value, "open")) return false
  if (!Object.hasOwn(value, "high")) return false
  if (!Object.hasOwn(value, "low")) return false
  if (!Object.hasOwn(value, "close")) return false
  if (!((typeof value["timestamp"] === 'number' && Number.isFinite(value["timestamp"]) && Number.isInteger(value["timestamp"])))) return false
  if (!((typeof value["open"] === 'number' && Number.isFinite(value["open"])))) return false
  if (!((typeof value["high"] === 'number' && Number.isFinite(value["high"])))) return false
  if (!((typeof value["low"] === 'number' && Number.isFinite(value["low"])))) return false
  if (!((typeof value["close"] === 'number' && Number.isFinite(value["close"])))) return false
  if (value["volume"] !== undefined && !((typeof value["volume"] === 'number' && Number.isFinite(value["volume"])))) return false
  if (value["turnover"] !== undefined && !((typeof value["turnover"] === 'number' && Number.isFinite(value["turnover"])))) return false
  return true
}

export function isStreamQuote(value: unknown): value is StreamQuote {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "last" || key === "prevClose" || key === "timestamp")) return false
  if (!Object.hasOwn(value, "last")) return false
  if (!Object.hasOwn(value, "prevClose")) return false
  if (!Object.hasOwn(value, "timestamp")) return false
  if (!((typeof value["last"] === 'number' && Number.isFinite(value["last"])))) return false
  if (!((typeof value["prevClose"] === 'number' && Number.isFinite(value["prevClose"])))) return false
  if (!((typeof value["timestamp"] === 'number' && Number.isFinite(value["timestamp"]) && Number.isInteger(value["timestamp"])))) return false
  return true
}

export function isHelloFrame(value: unknown): value is HelloFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts" || key === "instruments" || key === "snapshotSize" || key === "period" || key === "adjustment" || key === "aggregation")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!Object.hasOwn(value, "instruments")) return false
  if (!Object.hasOwn(value, "snapshotSize")) return false
  if (!(value["type"] === "hello")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  if (!((Array.isArray(value["instruments"]) && value["instruments"].every((item) => (typeof item === 'string' && item.length >= 1))))) return false
  if (!((typeof value["snapshotSize"] === 'number' && Number.isFinite(value["snapshotSize"]) && Number.isInteger(value["snapshotSize"]) && value["snapshotSize"] >= 0))) return false
  if (value["period"] !== undefined && !(isKLinePeriod(value["period"]))) return false
  if (value["adjustment"] !== undefined && !(isKLineAdjustment(value["adjustment"]))) return false
  if (value["aggregation"] !== undefined && !(isBarAggregation(value["aggregation"]))) return false
  return true
}

export function isSnapshotFrame(value: unknown): value is SnapshotFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts" || key === "instrumentId" || key === "bars")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!Object.hasOwn(value, "instrumentId")) return false
  if (!Object.hasOwn(value, "bars")) return false
  if (!(value["type"] === "snapshot")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  if (!((typeof value["instrumentId"] === 'string' && value["instrumentId"].length >= 1))) return false
  if (!((Array.isArray(value["bars"]) && value["bars"].every((item) => isStreamBar(item))))) return false
  return true
}

export function isBarFrame(value: unknown): value is BarFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts" || key === "instrumentId" || key === "state" || key === "bar")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!Object.hasOwn(value, "instrumentId")) return false
  if (!Object.hasOwn(value, "state")) return false
  if (!Object.hasOwn(value, "bar")) return false
  if (!(value["type"] === "bar")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  if (!((typeof value["instrumentId"] === 'string' && value["instrumentId"].length >= 1))) return false
  if (!(value["state"] === "forming" || value["state"] === "closed")) return false
  if (!(isStreamBar(value["bar"]))) return false
  return true
}

export function isQuoteFrame(value: unknown): value is QuoteFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts" || key === "instrumentId" || key === "quote")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!Object.hasOwn(value, "instrumentId")) return false
  if (!Object.hasOwn(value, "quote")) return false
  if (!(value["type"] === "quote")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  if (!((typeof value["instrumentId"] === 'string' && value["instrumentId"].length >= 1))) return false
  if (!(isStreamQuote(value["quote"]))) return false
  return true
}

export function isStatusFrame(value: unknown): value is StatusFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts" || key === "instrumentId" || key === "status" || key === "detail")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!Object.hasOwn(value, "instrumentId")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!(value["type"] === "status")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  if (!((typeof value["instrumentId"] === 'string' && value["instrumentId"].length >= 1))) return false
  if (!(isStreamStatus(value["status"]))) return false
  if (value["detail"] !== undefined && !((typeof value["detail"] === 'string'))) return false
  return true
}

export function isPingFrame(value: unknown): value is PingFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!(value["type"] === "ping")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  return true
}

export function isErrorFrame(value: unknown): value is ErrorFrame {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "type" || key === "seq" || key === "ts" || key === "code" || key === "message" || key === "retryable" || key === "instrumentId")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "seq")) return false
  if (!Object.hasOwn(value, "ts")) return false
  if (!Object.hasOwn(value, "code")) return false
  if (!Object.hasOwn(value, "message")) return false
  if (!Object.hasOwn(value, "retryable")) return false
  if (!(value["type"] === "error")) return false
  if (!((typeof value["seq"] === 'number' && Number.isFinite(value["seq"]) && Number.isInteger(value["seq"]) && value["seq"] >= 0))) return false
  if (!((typeof value["ts"] === 'number' && Number.isFinite(value["ts"]) && Number.isInteger(value["ts"])))) return false
  if (!(isStreamErrorCode(value["code"]))) return false
  if (!((typeof value["message"] === 'string'))) return false
  if (!(typeof value["retryable"] === 'boolean')) return false
  if (value["instrumentId"] !== undefined && !((typeof value["instrumentId"] === 'string' && value["instrumentId"].length >= 1))) return false
  return true
}

export function isStreamFrame(value: unknown): value is StreamFrame {
  return ((isHelloFrame(value) ? 1 : 0) + (isSnapshotFrame(value) ? 1 : 0) + (isBarFrame(value) ? 1 : 0) + (isQuoteFrame(value) ? 1 : 0) + (isStatusFrame(value) ? 1 : 0) + (isPingFrame(value) ? 1 : 0) + (isErrorFrame(value) ? 1 : 0) === 1)
}