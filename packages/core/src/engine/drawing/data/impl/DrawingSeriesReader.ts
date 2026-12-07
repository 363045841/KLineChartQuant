/**
 * 数据型绘图读取器：把共享序列当前的 buffer 投影成形状要的窗口。
 *
 * 不缓存数据、不保存读取结果：数据只在行情服务的 buffer 里。
 * 这里只保留共享序列句柄与在途窗口集合，避免同步几何每帧重复发起同一读取。
 */

import type { BarsOptions, BarsSeries } from '@/data/service/index.js'
import { DEFAULT_BAR_PAGE_LIMIT } from '@/data/buffer/impl/marketDataPolicy.js'
import { OLDER_DATA_STATUS } from '@/data/provider/types.js'
import type { BarAggregation } from '@/data/provider/types.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { periodMs } from '@/foundation/time/period.js'
import type { DrawingSeriesQuery, DrawingSeriesState } from '../types.js'
import { DRAWING_SERIES_MAX_BARS } from '../types.js'
import { finerTimeframes, resolveFinerTimeframe } from './finerTimeframes.js'

/** 同步读取数据型图元的窗口；几何每帧调用。 */
export interface DrawingSeriesReader {
  /**
   * 读取当前窗口。
   *
   * @param query 形状声明的窗口
   * @returns 从共享 buffer 派生的状态；窗口未覆盖时发起一次读取并返回 `loading`
   */
  read(query: DrawingSeriesQuery): DrawingSeriesState
  dispose(): void
}

/** 读取器依赖：行情入口、能力查询与当前图表身份全部由宿主注入。 */
export interface DrawingSeriesReaderOptions {
  readonly currentSpec: () => SymbolSpec | null
  /** 图表当前周期；已包含缺省值，是“图表周期”的唯一来源。 */
  readonly chartPeriod: () => string
  /** 数据源声明的可请求周期；来自 `MarketDataService.supportedBarPeriods`。 */
  readonly supportedPeriods: (spec: SymbolSpec) => readonly string[]
  readonly aggregation: (spec: SymbolSpec) => BarAggregation
  /** 租一条共享序列；与图表、指标走同一个 `MarketDataService.bars`。 */
  readonly acquire: (spec: SymbolSpec, options: BarsOptions) => BarsSeries
  /** 共享序列的数据或状态变化时请求重绘。 */
  readonly onUpdate: () => void
}

/** 一个已租用的共享序列；释放时先退订再交还引用。 */
interface SeriesHandle {
  readonly series: BarsSeries
  readonly release: () => void
}

/**
 * 创建数据型绘图读取器。
 *
 * @param options 行情入口、能力查询与重绘回调
 * @returns 同步读取入口与销毁函数
 */
export function createDrawingSeriesReader(
  options: DrawingSeriesReaderOptions,
): DrawingSeriesReader {
  const handles = new Map<string, SeriesHandle>()
  /** 已发起读取、尚未结算的窗口；只用于去重，不参与状态推导。 */
  const requested = new Set<string>()
  let marketKey: string | null = null
  let disposed = false

  /** 释放全部共享序列引用；换品种或销毁时使用。 */
  function releaseAll(): void {
    for (const handle of handles.values()) handle.release()
    handles.clear()
    requested.clear()
  }

  /** 图表身份变化时整体失效，避免把旧品种的序列留在内存里。 */
  function syncMarket(spec: SymbolSpec): void {
    const next = [
      spec.instrument.id,
      spec.adjust ?? '',
      options.chartPeriod(),
      options.aggregation(spec),
    ].join('|')
    if (marketKey === next) return
    releaseAll()
    marketKey = next
  }

  /** 取得共享序列；每个解析周期只租一次，随读取器释放。 */
  function handle(timeframe: string, spec: SymbolSpec): BarsSeries {
    const existing = handles.get(timeframe)
    if (existing) return existing.series
    const series = options.acquire(
      { ...spec, period: timeframe },
      {
        aggregation: options.aggregation(spec),
        initialBars: DEFAULT_BAR_PAGE_LIMIT,
        deferLive: true,
      },
    )
    // 数据、加载与错误信号都来自序列本身：任一变化只失效绘图层。
    const unsubscribers = [
      series.data.subscribe(options.onUpdate),
      series.loading.subscribe(options.onUpdate),
      series.lastError.subscribe(options.onUpdate),
    ]
    handles.set(timeframe, {
      series,
      release: () => {
        for (const unsubscribe of unsubscribers) unsubscribe()
        series.dispose()
      },
    })
    return series
  }

  /** 窗口未被覆盖时补一次历史；同一窗口只发起一次。 */
  function requestWindow(key: string, series: BarsSeries, query: DrawingSeriesQuery): void {
    const range = series.loadedTimeRange
    if (range !== null && range.earliestTs <= query.from) return
    if (series.olderData === OLDER_DATA_STATUS.EXHAUSTED) return
    if (requested.has(key)) return
    requested.add(key)
    void series
      .readRange(query.from, query.to)
      .catch(() => {})
      .finally(() => {
        requested.delete(key)
        options.onUpdate()
      })
  }

  function read(query: DrawingSeriesQuery): DrawingSeriesState {
    const spec = options.currentSpec()
    if (disposed || spec === null || spec.incremental === false) {
      return { state: 'unavailable', reason: 'none-lower' }
    }
    syncMarket(spec)
    const chartPeriod = options.chartPeriod()
    const candidates = finerTimeframes(options.supportedPeriods(spec), chartPeriod)
    const timeframe = resolveFinerTimeframe(query.timeframe, candidates, chartPeriod)
    if (timeframe === null) return { state: 'unavailable', reason: 'none-lower' }
    const barMs = periodMs(timeframe)
    if (
      !(query.to > query.from) ||
      (query.to - query.from) / barMs > DRAWING_SERIES_MAX_BARS
    ) {
      return { state: 'unavailable', reason: 'too-wide' }
    }

    const series = handle(timeframe, spec)
    requestWindow(`${timeframe}|${query.from}|${query.to}`, series, query)
    const bars = series.sliceRange(query.from, query.to)
    if (bars.length > 0) return { state: 'ready', timeframe, bars }
    if (series.loading.peek()) return { state: 'loading', timeframe }
    if (series.lastError.peek() !== null) return { state: 'unavailable', reason: 'fetch-failed' }
    return { state: 'empty', timeframe }
  }

  return {
    read,
    dispose(): void {
      if (disposed) return
      disposed = true
      releaseAll()
      marketKey = null
    },
  }
}
