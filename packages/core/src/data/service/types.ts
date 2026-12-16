/**
 * 行情服务契约：图表、计算与警报共用的唯一取数入口。
 *
 * 只有本模块可以查询 Provider、订阅实时流并合并历史；调用方只读取序列，
 * 不再各自维护缓存、分页或实时补偿。
 */
import type { SymbolSpec } from '@/data/symbolSpec.js'
import type { OptionReader } from '@363045841yyt/klinechart-plot-contracts'
import type { ReadonlySignal } from '@/foundation/reactivity/signal.js'
import type { KLineData, TimeShareData } from '@/foundation/types/price.js'
import type {
  BarsCacheQuery,
  BarsCacheResult,
  BarsWindowCacheQuery,
  BarsWindowCacheResult,
  CoverageResult,
  DataChange,
  LoadedTimeRange,
  MarketDataCacheStats,
  TimeShareCacheQuery,
  TimeShareCacheResult,
  TimeShareRangeCacheQuery,
  TimeShareRangeCacheResult,
} from '../buffer/types.js'
import type {
  BarAggregation,
  InstrumentDescriptor,
  KLineAdjustment,
  KLinePeriod,
  OlderDataStatus,
  SourceCapabilities,
  TimeShareRange,
  TradingDate,
} from '../provider/types.js'
import type { FootprintRange, FootprintSnapshot } from '../footprint/types.js'
import type { BarsSelection } from '../buffer/seriesSelection.js'

/** K 线序列的取数参数；周期与复权由 spec 携带，这里只声明序列差异。 */
export interface BarsOptions {
  /** 合并周期；不合并也显式传入原始聚合值。 */
  readonly aggregation: BarAggregation
  /** 首批至少加载多少根；调用方按自己的展示需求决定。 */
  readonly initialBars: number
  readonly deferLive?: boolean
}

/** K 线序列只读视图；生产写入能力不暴露给消费者。 */
export interface BarsSeries {
  readonly initialHistory: Promise<void>
  startLive(): void
  ensureCoverageFrom(fromTime: number): Promise<CoverageResult>
  /**
   * 读取 `[from, to]` 的 K 线：buffer 已覆盖直接返回，否则按需补历史后返回。
   *
   * 调用方只 await 一次；从 buffer 还是网络取由行情服务决定，数据统一留在共享 buffer。
   */
  readRange(fromTime: number, toTime: number): Promise<readonly KLineData[]>
  /** 同步读取共享 buffer 的 `[from, to]` 切片；不触发请求，供同步渲染使用。 */
  sliceRange(fromTime: number, toTime: number): readonly KLineData[]
  readonly data: ReadonlySignal<DataChange<KLineData>>
  readonly loading: ReadonlySignal<boolean>
  readonly lastError: ReadonlySignal<string | null>
  readonly loadedTimeRange: LoadedTimeRange | null
  readonly olderData: OlderDataStatus
  readonly timezone: string | null
  /** 实际解析到的品种；首屏返回前等于请求品种。 */
  readonly instrument: InstrumentDescriptor
  /** 数据源声明的能力；用于脚本时间与成交流判断。 */
  readonly capabilities: SourceCapabilities | null
  getRawData(): readonly KLineData[]
  /** 向前补一页；返回本次是否真正推进、或数据源已耗尽。 */
  loadOlder(limit: number): Promise<CoverageResult>
  /** 释放一个使用者；最后一个使用者离开时才销毁序列。 */
  dispose(): void
}

/** 行情服务提交的 K 线修订；历史、实时更新和收盘由写入方区分。 */
export interface BarsUpdate {
  readonly selection: BarsSelection
  readonly instrument: InstrumentDescriptor
  readonly revision: number
  readonly change: DataChange<KLineData>
  readonly realtime?: import('@363045841yyt/klinechart-plot-contracts').ScriptRealtimeBar
}

/** 分时序列参数；单日与多日共用同一条加载路径。 */
export interface TimeShareOptions {
  /** 交易日数量；单日传 1。 */
  readonly days: number
  /** 截止交易日；缺省表示最新交易日。 */
  readonly tradingDate?: TradingDate
}

/** 分时序列只读视图。 */
export interface TimeShareSeries {
  readonly data: ReadonlySignal<DataChange<TimeShareData>>
  readonly loading: ReadonlySignal<boolean>
  readonly lastError: ReadonlySignal<string | null>
  readonly range: ReadonlySignal<TimeShareRange | null>
  getRawData(): readonly TimeShareData[]
  getPreClose(): number | null
  dispose(): void
}

/** 足迹序列参数；档位宽度决定数据身份，展示口径只影响投影。 */
export interface FootprintOptions {
  readonly rowSize: string
}

/** 足迹序列只读视图；历史补齐与当前 bar 刷新由调用方串行驱动。 */
export interface FootprintSeriesHandle {
  readonly snapshot: ReadonlySignal<FootprintSnapshot>
  /** 取一批历史区间，成功后标记覆盖。 */
  load(ranges: ReadonlyArray<FootprintRange>): Promise<void>
  /** 取当前 bar 的部分区间，不标记历史覆盖。 */
  refresh(range: FootprintRange): Promise<void>
  /** 该 bar 的历史是否已覆盖。 */
  has(timestamp: number): boolean
  dispose(): void
}

/** 一次性读取一页历史；供脚本计算等只读消费者使用。 */
export interface BarsPageRequest {
  readonly spec: SymbolSpec
  readonly aggregation: BarAggregation
  readonly limit: number
  /** 排他上界；缺省从最新一根开始。 */
  readonly beforeTimestamp?: number
  readonly signal?: AbortSignal
}

/** 按来源与代码读取一页；跨品种脚本请求没有现成描述符时使用。 */
export interface BarsSymbolRequest {
  readonly source: string
  readonly symbol: string
  readonly period: KLinePeriod
  readonly adjustment: KLineAdjustment
  readonly aggregation: BarAggregation
  readonly limit: number
  readonly beforeTimestamp?: number
  readonly signal?: AbortSignal
}

/** 一页历史的结果；只含调用方需要的字段。 */
export interface BarsPage {
  readonly instrument: InstrumentDescriptor
  readonly data: readonly KLineData[]
  readonly older: OlderDataStatus
  readonly timezone: string
}

/** 行情服务唯一入口。 */
export interface MarketDataService {
  subscribeBars(listener: (selection: BarsSelection, update: BarsUpdate | null) => void): () => void
  /** 订阅 K 线序列；同一序列的多个使用者共享一份数据与一条连接。 */
  bars(spec: SymbolSpec, options: BarsOptions): BarsSeries
  /** 源声明的市场模型默认口径；按 source 与 marketModelId 解析，缺省 original。 */
  defaultAggregation(
    source: string,
    marketModelId?: string,
  ): import('../provider/types.js').BarAggregation
  /**
   * 当前源与品种共同支持的 K 线周期。
   *
   * 源级能力取宿主注册声明，品种级能力来自目录；设置面板、范围预置与放大镜共用这一份事实。
   */
  supportedBarPeriods(spec: SymbolSpec): readonly KLinePeriod[]
  /**
   * 解析当前品种可用的期权 reader。
   *
   * 按优先序在已启用的期权源中解析标的；没有映射或没有期权源时返回 null。
   * reader 绑定解析出的标的，读面请求里不再重复。
   */
  optionFor(symbol: string): OptionReader | null
  /** 订阅分时序列；分时不建立实时连接。 */
  timeShare(spec: SymbolSpec, options: TimeShareOptions): TimeShareSeries
  /** 订阅足迹序列；历史按 bar 区间取桶，当前 bar 由调用方轮询刷新。 */
  footprint(spec: SymbolSpec, options: FootprintOptions): FootprintSeriesHandle
  /** 读取一页历史，不建立订阅。 */
  read(request: BarsPageRequest): Promise<BarsPage>
  /** 按来源与代码读取一页，不建立订阅。 */
  readSymbol(request: BarsSymbolRequest): Promise<BarsPage>
  /** 按日期窗口查询；向前翻页与截断由服务处理。 */
  queryBarsWindow(query: BarsWindowCacheQuery): Promise<BarsWindowCacheResult>
  /** 查询一页 K 线；命中缓存直接返回。 */
  queryBars(query: BarsCacheQuery): Promise<BarsCacheResult>
  /** 查询单个交易日分时。 */
  queryTimeShare(query: TimeShareCacheQuery): Promise<TimeShareCacheResult>
  /** 查询多日分时。 */
  queryTimeShareRange(query: TimeShareRangeCacheQuery): Promise<TimeShareRangeCacheResult>
  /** 清空全部缓存并取消在途请求。 */
  clear(): void
  /** 共享缓存的近似内存用量。 */
  readonly stats: ReadonlySignal<MarketDataCacheStats>
  setMaxBytes(maxBytes: number): void
  dispose(): void
}
