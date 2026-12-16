/**
 * 前端主导的统一行情领域模型。
 * 数据源适配器负责把私有协议转换为这些类型，图表和 UI 不解析上游字段。
 */

import { Timeframe } from '@363045841yyt/klinechart-plot-contracts'
import type {
  OptionChainData,
  OptionChainRequest,
  OptionIvHistoryData,
  OptionIvHistoryRequest,
  OptionMetricsData,
  OptionMetricsRequest,
  OptionSurface,
} from '@363045841yyt/klinechart-plot-contracts'
import type { KLineData, TimeShareData } from '../../foundation/types/bar.js'
import type { MarketSessionConfig } from '../../foundation/utils/sessionTimeLabels.js'
import type { StreamTransportFactory } from '../stream/types.js'
import type { FootprintCapability, FootprintDataSource } from '../footprint/types.js'

/**
 * 前端可识别的品种类别；unknown 用于尚未完成语义归一化的数据源品种。
 * 运行时值与类型同名，宿主、脚本与 Agent 共用同一份枚举，不要再写裸字符串。
 */
export const InstrumentType = {
  Stock: 'stock',
  Index: 'index',
  Fund: 'fund',
  ETF: 'etf',
  Future: 'future',
  Option: 'option',
  Forex: 'forex',
  Crypto: 'crypto',
  Unknown: 'unknown',
} as const

export type InstrumentType = (typeof InstrumentType)[keyof typeof InstrumentType]

/** 完整枚举值，供输入校验；顺序与枚举声明一致。 */
export const INSTRUMENT_TYPES: readonly InstrumentType[] = Object.values(InstrumentType)

/** 已完成语义归一化的品种类别；排除 unknown，可作为筛选或歧义消解条件。 */
export type KnownInstrumentType = Exclude<InstrumentType, 'unknown'>

/** unknown 只表示数据源尚未归一化，不允许作为筛选条件参与匹配。 */
export const KNOWN_INSTRUMENT_TYPES: readonly KnownInstrumentType[] = INSTRUMENT_TYPES.filter(
  (value): value is KnownInstrumentType => value !== 'unknown',
)

/**
 * 判断资产类别是否可作为筛选条件参与匹配。
 * unknown 与缺省同义，仅表示数据源未完成归一化，返回 false 时调用方必须按“无条件”处理。
 */
export function isFilterableInstrumentType(
  value: InstrumentType | undefined,
): value is KnownInstrumentType {
  return value !== undefined && value !== 'unknown'
}

/**
 * 图表支持的标准 K 线周期；运行时值与类型同名。
 *
 * 值的唯一字面量表是 plot-contracts 的 `Timeframe`（同时是脚本 API 的周期枚举），
 * 这里只做宿主键名映射，禁止再写第二套字面量。对象顺序即由小到大的比较顺序，
 * `request.security` 判断目标周期是否低于主图时直接使用。
 */
export const KLinePeriod = {
  Min1: Timeframe.minute1,
  Min5: Timeframe.minute5,
  Min15: Timeframe.minute15,
  Min30: Timeframe.minute30,
  Min60: Timeframe.hour1,
  Hour4: Timeframe.hour4,
  Daily: Timeframe.day,
  Weekly: Timeframe.week,
  Monthly: Timeframe.month1,
  Quarterly: Timeframe.month3,
  Yearly: Timeframe.month12,
} as const

export type KLinePeriod = (typeof KLinePeriod)[keyof typeof KLinePeriod]

/** 周期清单：类型、白名单、Agent 参数与比较顺序都从这里派生。 */
export const KLINE_PERIODS: readonly KLinePeriod[] = Object.values(KLinePeriod)

/** 周期校验集合；只在模块内建一次，避免调用方各自复制清单。 */
const KLINE_PERIOD_SET: ReadonlySet<string> = new Set(KLINE_PERIODS)

/** 判断任意字符串是否为受支持的标准 K 线周期。 */
export function isKLinePeriod(value: string): value is KLinePeriod {
  return KLINE_PERIOD_SET.has(value)
}

/** 保留上游原生周期边界的聚合方式。 */
export const ORIGINAL_BAR_AGGREGATION = 'original'

/** 按数据源统一边界重采样的聚合方式。 */
export const UTC_BAR_AGGREGATION = 'utc'

/** 传统欧洲券商口径（EET 日界，UTC 周日短棒并入周一首根）。 */
export const NY_CLOSE_BAR_AGGREGATION = 'ny-close'

/**
 * K 线聚合方式：original 保留上游周期边界；aligned 由数据源按统一边界重采样；
 * europe-traditional 按传统欧洲券商口径合并 Exness 周日短棒（数据源侧口径）。
 */
export const BAR_AGGREGATIONS = [
  ORIGINAL_BAR_AGGREGATION,
  UTC_BAR_AGGREGATION,
  NY_CLOSE_BAR_AGGREGATION,
] as const

export type BarAggregation = (typeof BAR_AGGREGATIONS)[number]

/** 交易日换日时刻：指定时区的墙钟时刻。 */
export interface MarketDayBoundary {
  readonly time: string
  readonly zone: string
}

/** 市场常规交易时段，市场当地分钟数。 */
export interface MarketSessionRange {
  readonly open: number
  readonly close: number
}

/**
 * 一个市场模型的完整声明。
 *
 * 日界、默认口径、页上限与交易时段同源；图表、指标与警报只消费这一份。
 */
export interface MarketModel {
  readonly id: string
  readonly timeZone: string
  readonly dayBoundary: MarketDayBoundary
  readonly sessions: ReadonlyArray<MarketSessionRange>
  readonly slotMinutes: number
  readonly defaultAggregation: BarAggregation
  readonly supportedAggregations: ReadonlyArray<BarAggregation>
  readonly pageLimit: number
  readonly tradingDays: ReadonlyArray<number>
}

/** 图表支持的复权方式；运行时值与类型同名。 */
export const KLineAdjustment = {
  Qfq: 'qfq',
  Hfq: 'hfq',
  Splits: 'splits',
  None: 'none',
} as const

export type KLineAdjustment = (typeof KLineAdjustment)[keyof typeof KLineAdjustment]

/** 复权方式清单：类型、白名单、Agent 参数都从这里派生。 */
export const KLINE_ADJUSTMENTS: readonly KLineAdjustment[] = Object.values(KLineAdjustment)

/** 复权方式校验集合；只在模块内建一次。 */
const KLINE_ADJUSTMENT_SET: ReadonlySet<string> = new Set(KLINE_ADJUSTMENTS)

/** 判断任意字符串是否为受支持的复权方式。 */
export function isKLineAdjustment(value: string): value is KLineAdjustment {
  return KLINE_ADJUSTMENT_SET.has(value)
}

/** K 线请求未指定时使用的默认周期。 */
export const DEFAULT_KLINE_PERIOD: KLinePeriod = KLinePeriod.Daily

/** K 线请求未指定时使用的默认复权方式。 */
export const DEFAULT_KLINE_ADJUSTMENT: KLineAdjustment = KLineAdjustment.None

/** 当前游标之前的历史数据状态；unknown 表示数据源无法可靠判断。 */
export const OLDER_DATA_STATUS = {
  AVAILABLE: 'available',
  EXHAUSTED: 'exhausted',
  UNKNOWN: 'unknown',
} as const

/** 当前游标之前的历史数据状态。 */
export type OlderDataStatus = (typeof OLDER_DATA_STATUS)[keyof typeof OLDER_DATA_STATUS]

/** 成交量数值对应的业务单位。 */
export type VolumeUnit = 'share' | 'lot' | 'contract' | 'baseAsset' | 'tickVolume'

/** 品种所在交易时区的 YYYY-MM-DD 日历日。 */
export type TradingDate = `${number}-${number}-${number}`

/** 交易日字符串守卫：正则已经限制了形状，这里只把收窄结果交给领域类型。 */
export function isTradingDate(value: string): value is TradingDate {
  return /^\d{4}-\d{2}-\d{2}$/.test(value)
}

/** 数据源私有路由引用；除对应 Provider 外其他模块不得解析。 */
export type ProviderRef = Readonly<Record<string, string | number | boolean>>

/** 单个品种支持的 K 线能力。 */
export interface BarCapability {
  periods: ReadonlyArray<KLinePeriod>
  adjustments: ReadonlyArray<KLineAdjustment>
  /** Connector 单次请求的最大根数；批量历史目标由调用方沿游标补齐。 */
  maxBarsPerRequest?: number
}

/** 多日分时接口可一次查询的交易日范围。 */
export interface TimeShareRangeCapability {
  maxTradingDays: number
}

/** 期权能力：原始链与分析结果共用同一数据源，读面按 surfaces 声明。 */
export interface OptionCapability {
  readonly surfaces: ReadonlyArray<OptionSurface>
  /** 该源有采集的标的，例如 BTC、ETH。 */
  readonly underlyings?: ReadonlyArray<string>
  readonly maxRowsPerRequest?: number
  readonly retentionDays?: number
}

/** 单个品种可被前端启用的行情能力。 */
export interface InstrumentCapabilities {
  footprint?: FootprintCapability
  bars?: BarCapability
  /** 能按末根 K 线时间戳提供后续槽位的真实交易日历。 */
  tradingCalendar?: boolean
  timeShare?: boolean
  timeShareRange?: TimeShareRangeCapability
}

/** 数据源级能力声明，用于在请求前筛选流转候选源。 */
export interface SourceCapabilities {
  footprint?: FootprintCapability
  instrumentTypes: ReadonlyArray<InstrumentType>
  bars?: BarCapability
  /** 源实际支持的 K 线聚合口径；缺省表示只支持 original。 */
  aggregations?: ReadonlyArray<BarAggregation>
  /** 是否支持实时 K 线流。 */
  liveBars?: boolean
  timeShare?: boolean
  timeShareRange?: TimeShareRangeCapability
  /** 期权数据能力；缺失表示该源不提供期权。 */
  option?: OptionCapability
}

/** 搜索、选择、加载和比较流程共用的稳定品种描述。 */
export interface InstrumentDescriptor {
  /** 数据源范围内稳定且唯一的标识。 */
  id: string
  source: string
  symbol: string
  name: string
  instrumentType: InstrumentType
  exchange: string
  /** 对应 MarketSessionRegistry 的会话标识；纯深度品种可不提供。 */
  marketModelId?: string
  currency?: string
  tickSize?: number
  lotSize?: number
  /** 品种矢量品牌图标地址；省略时由视图层按市场目录解析或生成语义徽标。 */
  logoUrl?: string
  /** 成交量单位；由 Connector 在品种描述里一次声明，不在每个响应里重复。 */
  volumeUnit?: VolumeUnit
  providerRef?: ProviderRef
  capabilities: InstrumentCapabilities
}

/** 数据源在聚合源管理和注册表中展示的元数据。 */
export interface DataSourceDescriptor {
  id: string
  /** 共用一个 Connector 的 Provider 使用同一个连接 ID；省略时以 source ID 为连接 ID。 */
  connectionId?: string
  displayName: string
  description?: string
  /** 网络 Provider 的默认 Transport 地址。 */
  defaultBaseUrl?: string
  /** 宿主管理的凭据连接禁止通过图表偏好修改 Transport 地址。 */
  endpointEditable?: boolean
  /** 仅声明内置会话表没有的私有时段；共享时段统一放 builtinMarketSessions.json，注册前由前端校验。 */
  marketSessions?: Readonly<Record<string, MarketSessionConfig>>
  /** 宿主静态声明的市场模型；探测结果会覆盖同 id 的条目。 */
  marketModels?: ReadonlyArray<MarketModel>
  /** 后端或本地 Provider 声明的源级能力。 */
  capabilities?: SourceCapabilities
  /**
   * 该源是否启用实时 K 线流。
   *
   * 由注册声明（HTTP 源）或 stream 实现（宿主注册源）派生，探测结果不参与；
   * 缺失视为不提供。报价等其它通道不读这个字段。
   */
  liveBars?: boolean
}

/** 数据源探测状态。 */
export type MarketDataSourceStatus = 'online' | 'offline' | 'degraded'

/** 数据源探测结果；`capabilities` 是 Connector 的声明，只做展示与源列表。 */
export interface SourceProbeResult {
  status: MarketDataSourceStatus
  checkedAt: number
  latencyMs?: number
  message?: string
  /** Connector 上报的源级能力声明；不写回路由状态，取数也不依赖它。 */
  capabilities?: SourceCapabilities
  /** Connector 上报的市场模型；运行时注册进会话表。 */
  marketModels?: ReadonlyArray<MarketModel>
}

/** 品种目录搜索条件。 */
export interface InstrumentSearchQuery {
  keyword: string
  limit: number
  instrumentTypes?: ReadonlyArray<InstrumentType>
  signal?: AbortSignal
}

/**
 * 消费端寻址一个品种的最小路由字段。
 *
 * 与 instruments_query 的输出列同构：搜索工具决定 resolve 到哪一个源，
 * 行情查询与对比工具原样接受这组字段，缺省时由 Core 自行解析。
 */
export interface InstrumentRef {
  readonly symbol: string
  /** 数据源 id；省略时在全部已启用源中解析。 */
  readonly source?: string
  /** 交易所过滤，大小写不敏感。 */
  readonly exchange?: string
  /** 品种类别过滤；unknown 按“无条件”处理。 */
  readonly instrumentType?: InstrumentType
}

/** K 线游标分页查询；beforeTimestamp 为可选的 UTC 毫秒时间戳排他上界。 */
export interface BarQuery {
  instrument: InstrumentDescriptor
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  limit: number
  beforeTimestamp?: number
  signal?: AbortSignal
}

/** K 线序列及其展示所需元数据。 */
export interface BarSeries {
  instrumentId: string
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  timezone: string
  volumeUnit?: VolumeUnit
  data: ReadonlyArray<KLineData>
  /** 后端明确声明的游标历史状态，避免前端由空数组推断。 */
  olderData: OlderDataStatus
}

/** 从 anchorTimestamp 后第一个槽位开始，按逻辑 index 连续排列。 */
export interface TradingCalendar {
  anchorTimestamp: number
  futureTimestamps: ReadonlyArray<number>
}

export interface TradingCalendarQuery {
  instrument: InstrumentDescriptor
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  anchorTimestamp: number
  count: number
  signal?: AbortSignal
}

export interface TradingCalendarDataSource {
  fetch(query: TradingCalendarQuery): Promise<TradingCalendar>
}

/** 分时查询使用品种所在时区的 YYYY-MM-DD 交易日。 */
export interface TimeShareQuery {
  instrument: InstrumentDescriptor
  tradingDate: TradingDate
  signal?: AbortSignal
}

/** 分时序列及昨收、时区和成交量单位。 */
export interface ProviderTimeShareSeries {
  instrumentId: string
  tradingDate: TradingDate
  timezone: string
  preClose: number | null
  volumeUnit?: VolumeUnit
  data: ReadonlyArray<TimeShareData>
}

/** 单个交易日的分时点列及其独立昨收基准。 */
export interface TimeShareDay {
  tradingDate: TradingDate
  preClose: number | null
  data: ReadonlyArray<TimeShareData>
}

/** 按交易日升序排列的多日分时领域数据。 */
export interface TimeShareRange {
  instrumentId: string
  timezone: string
  requestedDays: number
  olderData: OlderDataStatus
  days: ReadonlyArray<TimeShareDay>
}

/** 多日分时查询条件。 */
export interface TimeShareRangeQuery {
  instrument: InstrumentDescriptor
  endTradingDate: TradingDate
  days: number
  signal?: AbortSignal
}

/** 品种目录能力。 */
export interface InstrumentCatalog {
  /** 通过稳定 ID 恢复品种；数据源接入必须实现，内置目录可逐步提供。 */
  resolve?(id: string, signal?: AbortSignal): Promise<InstrumentDescriptor>
  /** 按关键字和品种类别搜索当前 Provider 的品种目录。 */
  search(query: InstrumentSearchQuery): Promise<ReadonlyArray<InstrumentDescriptor>>
}

/** 历史 K 线能力。 */
export interface BarDataSource {
  /** 拉取指定品种、周期的最新一页或游标之前一页 K 线。 */
  fetch(query: BarQuery): Promise<BarSeries>
}

/** 历史或当日分时能力。 */
export interface TimeShareDataSource {
  /** 拉取指定品种在单个交易日内的分时序列。 */
  fetch(query: TimeShareQuery): Promise<ProviderTimeShareSeries>
}

/** 多日分时数据能力。 */
export interface TimeShareRangeDataSource {
  /** 拉取截止交易日前若干个实际交易日的分时序列。 */
  fetch(query: TimeShareRangeQuery): Promise<TimeShareRange>
}

/** 期权数据端：链与分析结果三个读面，标的由源解析。 */
export interface OptionDataSource {
  /** 图表品种映射到期权标的；没有映射返回 null。 */
  resolveUnderlying(symbol: string): string | null
  readChain(request: OptionChainRequest, signal?: AbortSignal): Promise<OptionChainData>
  readMetrics(request: OptionMetricsRequest, signal?: AbortSignal): Promise<OptionMetricsData>
  readIvHistory(request: OptionIvHistoryRequest, signal?: AbortSignal): Promise<OptionIvHistoryData>
}

/** 按能力组合的数据源接口，缺失模块表示数据源不支持该能力。 */
export interface MarketDataProvider {
  readonly footprint?: FootprintDataSource
  readonly source: DataSourceDescriptor
  /** 探测数据源可用性并返回本次检查结果。 */
  probe(signal?: AbortSignal): Promise<SourceProbeResult>
  readonly catalog?: InstrumentCatalog
  readonly bars?: BarDataSource
  readonly tradingCalendar?: TradingCalendarDataSource
  /** 宿主自带的实时连接；HTTP Provider 不提供，由 `data/stream` 的 SSE 传输兜底。 */
  readonly stream?: StreamTransportFactory
  readonly timeShare?: TimeShareDataSource
  readonly timeShareRange?: TimeShareRangeDataSource
  readonly option?: OptionDataSource
}

/** 宿主数据源品种，身份与能力复用聚合协议；来源由注册宿主补齐。 */
export interface DataSourceInstrument extends Omit<InstrumentDescriptor, 'source'> {
  timezone: string
  volumeUnit?: VolumeUnit
}

/** 一条完整序列的身份；时间一律使用 UTC 毫秒。 */
export interface BarsRequest {
  instrument: DataSourceInstrument
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  signal: AbortSignal
}

/** beforeTimestamp 是排他上界，缺省时请求最新一页。 */
export interface HistoryRequest extends BarsRequest {
  beforeTimestamp?: number
  limit: number
}

export interface HistoryPage {
  bars: ReadonlyArray<KLineData>
  olderData: OlderDataStatus
}

/** 增量流只提交完整单根快照；历史修正必须显式声明。 */
/** 用户实现的公开数据源；注册后与内置 Provider 共用路由、缓存和运行时。 */
export interface MarketDataSource
  extends Pick<
    MarketDataProvider,
    'footprint' | 'timeShare' | 'timeShareRange' | 'tradingCalendar' | 'option'
  > {
  id: string
  name: string
  capabilities: SourceCapabilities
  /** K 线源必须提供品种目录；纯期权源可以不提供。 */
  instruments?: {
    search(query: InstrumentSearchQuery): Promise<ReadonlyArray<DataSourceInstrument>>
    resolve(id: string, signal: AbortSignal): Promise<DataSourceInstrument>
  }
  /** 实时流由宿主提供同形状传输；缺失表示该来源没有实时能力。 */
  readonly stream?: StreamTransportFactory
  /** K 线能力；纯期权源可以不提供。 */
  bars?: {
    fetch(request: HistoryRequest): Promise<HistoryPage>
  }
}

/** 前端可稳定处理的行情错误分类。 */
export type MarketDataErrorCode =
  | 'INVALID_REQUEST'
  | 'UNSUPPORTED_CAPABILITY'
  | 'INSTRUMENT_NOT_FOUND'
  | 'UPSTREAM_UNAVAILABLE'
  | 'TIMEOUT'
  | 'ABORTED'
  | 'INVALID_RESPONSE'
  | 'UNKNOWN'

/** Provider 抛出或返回给上层错误边界的统一错误信息。 */
export interface MarketDataFailure {
  code: MarketDataErrorCode
  message: string
  source: string
  retryable: boolean
  details?: Readonly<Record<string, unknown>>
}

// ---------------------------------------------------------------------------
// 注册表与 Router 契约
// ---------------------------------------------------------------------------

/** 未指定具体数据源时的路由来源标识。 */
export const AUTO_SOURCE = 'auto'

/** 单个行情数据源的运行时配置。 */
export interface MarketDataSourceConfig {
  enabled: boolean
  /** 是否参与品种搜索；与自动行情路由的 enabled 独立。 */
  searchEnabled?: boolean
  priority: number
  baseUrl?: string
}

/** 数据源配置的局部更新。 */
export type MarketDataSourceConfigPatch = Partial<MarketDataSourceConfig>

/** 源级能力筛选条件。 */
export interface SourceCapabilityQuery {
  capability: 'bars' | 'timeShare' | 'timeShareRange' | 'option'
  instrumentType?: InstrumentType
  period?: KLinePeriod
  adjustment?: KLineAdjustment
  aggregation?: BarAggregation
  days?: number
  /** 期权读面筛选；只在 capability 为 option 时有意义。 */
  surface?: OptionSurface
}

/** Router 识别的统一品种身份，不包含任何 Provider 私有路由字段。 */
export interface SourceRouterInstrumentIdentity {
  symbol: string
  exchange?: string
  instrumentType?: InstrumentType
}

/** K 线流转请求。 */
export interface SourceRouterBarsRequest extends SourceRouterInstrumentIdentity {
  preferredSource?: string
  instrument?: InstrumentDescriptor
  period: KLinePeriod
  adjustment: KLineAdjustment
  aggregation: BarAggregation
  limit: number
  beforeTimestamp?: number
  signal?: AbortSignal
}

/** 分时流转请求。 */
export interface SourceRouterTimeShareRequest extends SourceRouterInstrumentIdentity {
  preferredSource?: string
  instrument?: InstrumentDescriptor
  tradingDate?: TradingDate
  resolveTradingDate?: (instrument: InstrumentDescriptor) => TradingDate
  signal?: AbortSignal
}

/** 多日分时流转请求。 */
export interface SourceRouterTimeShareRangeRequest extends SourceRouterInstrumentIdentity {
  preferredSource?: string
  instrument?: InstrumentDescriptor
  endTradingDate?: TradingDate
  resolveEndTradingDate?: (instrument: InstrumentDescriptor) => TradingDate
  days: number
  signal?: AbortSignal
}

/** 单次源尝试的结果，用于链耗尽后的诊断。 */
export interface SourceRouteAttempt {
  source: string
  code: MarketDataErrorCode
  message: string
}

/** 成功请求的实际 Provider 与目标源品种。 */
export interface RoutedMarketData<T> {
  series: T
  provider: MarketDataProvider
  instrument: InstrumentDescriptor
  attempts: ReadonlyArray<SourceRouteAttempt>
}
