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
