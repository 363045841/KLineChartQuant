/** 图表实例级行情内存缓存：按领域请求补齐数据覆盖范围并复用 Provider 请求结果。 */
import type { KLineData } from '@/foundation/types/bar.js'
import type {
  BarsCacheQuery,
  BarsCacheResult,
  BarsWindowCacheQuery,
  BarsWindowCacheResult,
  MarketDataCacheStats,
  TimeShareCacheQuery,
  TimeShareCacheResult,
  TimeShareRangeCacheQuery,
  TimeShareRangeCacheResult,
} from '../types.js'
import { ERROR_CODES, KLineChartError } from '@/errors.js'
import { asReadonlySignal, createSignal, type ReadonlySignal } from '@/foundation/reactivity/signal.js'
import { formatDateInTimeZone } from '@/foundation/time/index.js'
import type { MarketDataProviderRegistry } from '../../provider/registry.js'
import { SourceRouter } from '../../provider/impl/router.js'
import { barsLimit } from '../../provider/capability.js'
import type {
  BarAggregation,
  BarSeries,
  InstrumentDescriptor,
  InstrumentType,
  OlderDataStatus,
  TimeShareRange,
  TradingDate,
} from '../../provider/types.js'
import {
  AUTO_SOURCE,
  KLINE_ADJUSTMENTS,
  KLINE_PERIODS,
  KLineAdjustment,
  KLinePeriod,
  OLDER_DATA_STATUS,
  ORIGINAL_BAR_AGGREGATION,
} from '../../provider/types.js'
import {
  DEFAULT_MARKET_DATA_CACHE_MAX_BYTES,
  FETCH_TOTAL_ATTEMPTS,
  isRetryableFetchError,
  retryBackoffMs,
} from './marketDataPolicy.js'
import {
  instrumentKeyFromSpec,
  LATEST_TRADING_DATE,
  seriesSelectionKey,
  type BarsSelection,
} from '../seriesSelection.js'

/** Agent 日期窗口查询最多向前翻的页数；用尽仍未覆盖 `from` 时如实标记截断。 */
const BARS_WINDOW_PAGE_BUDGET = 12

/** 窗口查询尾页回源的间隔：10 秒足够跟上新 K 线，又不会把上游打成轮询。 */
const TAIL_REFRESH_MS = 10 * 1000

/** 成交查询沿用公共请求生命周期，范围由成交完整性记录决定。 */interface CacheEntry {
  source: string
  instrument: InstrumentDescriptor
  series: Omit<BarSeries, 'data' | 'olderData'>
  data: KLineData[]
  olderData: OlderDataStatus
}

type CacheEntryKind = 'bars' | 'timeShares' | 'timeShareRanges'

/** 全部行情共用一个预算条目表；领域条目只声明大小，不重复保存数据引用。 */
type CacheEntryMetadata = { readonly key: string; readonly bytes: number; readonly kind: CacheEntryKind }

/** 领域规则每次提供一个请求步骤，分页循环由公共协调器执行。 */
interface QueryPlan {
  next(): (() => Promise<void>) | null
}

/** 将单页上游结果规范为时间升序且时间戳唯一的数据，保留同时间戳的最后一条修正值。 */
function normalizeIncomingBars(incoming: ReadonlyArray<KLineData>): KLineData[] {
  let ordered = true
  for (let index = 1; index < incoming.length; index++) {
    if (incoming[index - 1].timestamp > incoming[index].timestamp) {
      ordered = false
      break
    }
  }
  const source = ordered
    ? incoming
    : [...incoming].sort((left, right) => left.timestamp - right.timestamp)
  const normalized: KLineData[] = []
  for (const item of source) {
    const last = normalized[normalized.length - 1]
    if (last?.timestamp === item.timestamp) normalized[normalized.length - 1] = item
    else normalized.push(item)
  }
  return normalized
}

/** 线性合并缓存与单页数据，后到的上游修正值覆盖相同时间戳的旧值。 */
function mergeBars(
  existing: ReadonlyArray<KLineData>,
  incoming: ReadonlyArray<KLineData>,
): KLineData[] {
  const normalizedIncoming = normalizeIncomingBars(incoming)
  const merged: KLineData[] = []
  let existingIndex = 0
  let incomingIndex = 0

  while (existingIndex < existing.length && incomingIndex < normalizedIncoming.length) {
    const existingItem = existing[existingIndex]
    const incomingItem = normalizedIncoming[incomingIndex]
    if (existingItem.timestamp < incomingItem.timestamp) {
      merged.push(existingItem)
      existingIndex++
    } else if (existingItem.timestamp > incomingItem.timestamp) {
      merged.push(incomingItem)
      incomingIndex++
    } else {
      merged.push(incomingItem)
      existingIndex++
      incomingIndex++
    }
  }
  merged.push(...existing.slice(existingIndex), ...normalizedIncoming.slice(incomingIndex))
  return merged
}

/** 将未知异常转换为统一的展示错误。 */
function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim()) return error.message
  return String(error || 'Market data request failed')
}

/** 等待重试间隔，同时允许图表销毁立即取消等待。 */
function waitForRetry(delay: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, delay)
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** 计算同一逻辑序列的稳定内存 key；auto 在首个成功响应后锁定实际来源。 */
function cacheKey(query: {
  readonly symbol: string
  readonly period: string
  readonly adjustment: string
  readonly aggregation: string
  readonly source?: string
  readonly instrument?: InstrumentDescriptor
  readonly exchange?: string
  readonly instrumentType?: InstrumentType
}): string {
  return [
    query.source ?? AUTO_SOURCE,
    query.instrument?.id ?? '',
    query.instrument?.instrumentType ?? query.instrumentType ?? '',
    query.instrument?.exchange ?? query.exchange ?? '',
    query.symbol,
    query.period,
    query.adjustment,
    query.aggregation,
  ].join(':')
}

/** 以 JSON 有效载荷的四倍估算对象图占用，涵盖 JS 对象和数组的额外开销。 */
function estimateBytes(value: unknown): number {
  try {
    return Math.max(1_024, JSON.stringify(value).length * 4)
  } catch {
    return 1_024
  }
}

/** 仅允许一个覆盖请求补齐同一缓存条目，避免并发滚动重复拉取同一页。 */
export class MarketDataCache {
  private readonly router: SourceRouter
  private readonly registry: MarketDataProviderRegistry
  private readonly bars = new Map<string, CacheEntry>()
  private readonly timeShares = new Map<string, TimeShareCacheResult>()
  private readonly timeShareRanges = new Map<string, TimeShareRangeCacheResult>()
  private readonly pending = new Map<string, Promise<void>>()
  /** 窗口查询尾页回源的节流时间，按序列记录。 */
  private readonly tailRefreshedAt = new Map<string, number>()
  private readonly entries = new Map<string, CacheEntryMetadata>()
  private readonly statsSignal = createSignal<MarketDataCacheStats>({
    usedBytes: 0,
    maxBytes: DEFAULT_MARKET_DATA_CACHE_MAX_BYTES,
    entryCount: 0,
  })
  private lifecycleAbortController = new AbortController()
  private usedBytes = 0
  private maxBytes = DEFAULT_MARKET_DATA_CACHE_MAX_BYTES
  private destroyed = false
  private readonly unsubscribeRegistry: () => void

  /** 供设置界面观察的缓存近似内存使用量。 */
  readonly stats = asReadonlySignal(this.statsSignal)

  /** 创建绑定一个 Provider Registry 的图表实例级缓存。 */
  constructor(registry: MarketDataProviderRegistry, private readonly readLiveBars: (selection: BarsSelection) => readonly KLineData[]) {
    this.router = new SourceRouter(registry)
    this.registry = registry
    let previous = registry.state.peek()
    this.unsubscribeRegistry = registry.state.subscribe(() => {
      const next = registry.state.peek()
      const changedSources = [...previous.providers]
        .filter(([id, provider]) => {
          const connectionId = provider.source.connectionId ?? id
          return (
            next.providers.get(id) !== provider ||
            previous.connections.get(connectionId) !== next.connections.get(connectionId)
          )
        })
        .map(([id]) => id)
      previous = next
      if (changedSources.length) {
        this.clear()
      }
    })
  }

  /** 查询一页 K 线；缓存命中该页则直接返回，否则请求 Provider 一页并合并。 */
  async queryBars(query: BarsCacheQuery, includeLive = true): Promise<BarsCacheResult> {
    this.throwIfDestroyed()
    if (!Number.isInteger(query.limit) || query.limit < 1) {
      throw new TypeError('[MarketDataCache] limit must be a positive integer')
    }
    if (query.beforeTimestamp !== undefined && !Number.isFinite(query.beforeTimestamp)) {
      throw new TypeError('[MarketDataCache] beforeTimestamp must be a finite timestamp')
    }

    const key = cacheKey(query)
    await this.ensurePage(key, query)
    this.throwIfDestroyed()
    const entry = this.bars.get(key)
    if (!entry) throw new Error('[MarketDataCache] query completed without a cache entry')
    this.touchEntry('bars', key)

    const live = includeLive
      ? this.readLiveBars({
          kind: 'bars',
          instrumentKey: instrumentKeyFromSpec({ instrument: entry.instrument }),
          source: entry.source,
          period: entry.series.period,
          adjustment: entry.series.adjustment,
          aggregation: entry.series.aggregation,
        })
      : []
    const bars = live.length ? mergeBars(entry.data, live) : entry.data
    const beforeTimestamp = query.beforeTimestamp
    const data =
      beforeTimestamp === undefined
        ? bars.slice(-query.limit)
        : bars.filter((item) => item.timestamp < beforeTimestamp).slice(-query.limit)
    return {
      source: entry.source,
      instrument: entry.instrument,
      series: { ...entry.series, data: [...data], olderData: entry.olderData },
    }
  }

  /**
   * 按日期窗口查询 K 线。
   *
   * 调用方只表达"要哪段、最多多少根"，向前翻多少页由这里决定：先取最新一页，
   * 再以最早一根为游标回退，直到覆盖 `from`、历史耗尽或页预算用完。
   * `limit` 始终是返回根数上限，窗口未被覆盖时用 `truncated` 明示。
   */
  async queryBarsWindow(query: BarsWindowCacheQuery): Promise<BarsWindowCacheResult> {
    const collected: KLineData[] = []
    const seen = new Set<number>()
    // 窗口只有一个下界：有 from 就覆盖到 from，只给 to 就覆盖到 to。
    const lowerBound = query.from ?? query.to
    let page = await this.queryBars(query)
    const timezone = page.series.timezone
    let olderData = page.series.olderData
    let covered = lowerBound === undefined

    for (let pageIndex = 0; ; pageIndex++) {
      for (const bar of page.series.data) {
        if (seen.has(bar.timestamp)) continue
        seen.add(bar.timestamp)
        const date = formatDateInTimeZone(bar.timestamp, timezone)
        if (query.to !== undefined && date > query.to) continue
        if (query.from !== undefined && date < query.from) continue
        collected.push(bar)
      }
      const earliest = page.series.data[0]
      if (lowerBound !== undefined && earliest !== undefined) {
        covered = formatDateInTimeZone(earliest.timestamp, timezone) <= lowerBound
      }
      olderData = page.series.olderData
      if (covered || olderData === OLDER_DATA_STATUS.EXHAUSTED) break
      if (collected.length >= query.limit || pageIndex + 1 >= BARS_WINDOW_PAGE_BUDGET) break
      const next = await this.queryBars({ ...query, beforeTimestamp: earliest!.timestamp })
      olderData = next.series.olderData
      if (next.series.data.length === 0) break
      page = next
    }

    collected.sort((left, right) => left.timestamp - right.timestamp)
    const data =
      collected.length > query.limit ? collected.slice(collected.length - query.limit) : collected
    return {
      source: page.source,
      instrument: page.instrument,
      series: { ...page.series, data, olderData },
      truncated: !covered && olderData !== OLDER_DATA_STATUS.EXHAUSTED,
    }
  }

  /** 查询单个交易日分时，命中后直接返回缓存快照。 */
  /** 指定序列失效后重新请求，等待旧查询完成后再撤销其缓存事实。 */
  async refreshBars(
    query: BarsCacheQuery & { source: string; instrument: InstrumentDescriptor },
  ): Promise<BarsCacheResult> {
    const key = cacheKey(query)
    const keys = new Set([key])
    for (const [candidate, entry] of this.bars) {
      if (
        entry.source === query.source &&
        entry.instrument.id === query.instrument?.id &&
        entry.series.period === query.period &&
        entry.series.adjustment === query.adjustment &&
        entry.series.aggregation === query.aggregation
      )
        keys.add(candidate)
    }
    await Promise.all(
      [...keys].map((candidate) => this.pending.get(this.entryId('bars', candidate))),
    )
    query.signal?.throwIfAborted()
    for (const candidate of keys) {
      this.bars.delete(candidate)
      const id = this.entryId('bars', candidate)
      const metadata = this.entries.get(id)
      if (metadata) {
        this.usedBytes -= metadata.bytes
        this.entries.delete(id)
      }
    }
    this.publishStats()
    // 重查覆盖原窗口，但每页仍遵守源声明的最大根数。
    const maximum =
      barsLimit({
        source: this.registry.getRequired(query.source).source.capabilities,
      }) ?? query.limit
    let result = await this.queryBars({ ...query, limit: Math.min(query.limit, maximum) }, false)
    let data = [...result.series.data]
    while (
      data.length < query.limit &&
      result.series.olderData !== OLDER_DATA_STATUS.EXHAUSTED &&
      data.length > 0
    ) {
      const beforeTimestamp = data[0].timestamp
      result = await this.queryBars({
        ...query,
        beforeTimestamp,
        limit: Math.min(query.limit - data.length, maximum),
      }, false)
      if (result.series.data.length === 0) break
      data = [...result.series.data, ...data]
    }
    return { ...result, series: { ...result.series, data } }
  }

  async queryTimeShare(query: TimeShareCacheQuery): Promise<TimeShareCacheResult> {
    this.throwIfDestroyed()
    if (!query.tradingDate && !query.resolveTradingDate) {
      throw new TypeError('[MarketDataCache] tradingDate or resolveTradingDate is required')
    }
    const key = `${cacheKey({
      ...query,
      period: KLinePeriod.Daily,
      adjustment: KLineAdjustment.None,
      aggregation: ORIGINAL_BAR_AGGREGATION,
    })}:${query.tradingDate ?? LATEST_TRADING_DATE}`
    const cached = this.timeShares.get(key)
    if (cached) {
      this.touchEntry('timeShares', key)
      return cached
    }
    const result = await this.router.timeShare({
      preferredSource: query.source,
      instrument: query.instrument,
      symbol: query.symbol,
      exchange: query.exchange,
      instrumentType: query.instrumentType,
      tradingDate: query.tradingDate,
      resolveTradingDate: query.resolveTradingDate,
      signal: this.requestSignal(query.signal),
    })
    this.throwIfDestroyed()
    const value = {
      source: result.provider.source.id,
      instrument: result.instrument,
      series: result.series,
    }
    this.timeShares.set(key, value)
    this.recordEntry({ kind: 'timeShares', key, bytes: estimateBytes(value) })
    return value
  }

  /** 查询多个交易日分时，命中相同截止日和天数后直接返回缓存快照。 */
  async queryTimeShareRange(query: TimeShareRangeCacheQuery): Promise<TimeShareRangeCacheResult> {
    this.throwIfDestroyed()
    if (!query.endTradingDate && !query.resolveEndTradingDate) {
      throw new TypeError('[MarketDataCache] endTradingDate or resolveEndTradingDate is required')
    }
    const key = `${cacheKey({
      ...query,
      period: KLinePeriod.Daily,
      adjustment: KLineAdjustment.None,
      aggregation: ORIGINAL_BAR_AGGREGATION,
    })}:${query.endTradingDate ?? LATEST_TRADING_DATE}:${query.days}`
    const cached = this.timeShareRanges.get(key)
    if (cached) {
      this.touchEntry('timeShareRanges', key)
      return cached
    }
    const {
      provider,
      instrument,
      series: range,
    } = await this.router.timeShareRange({
      preferredSource: query.source,
      instrument: query.instrument,
      symbol: query.symbol,
      exchange: query.exchange,
      instrumentType: query.instrumentType,
      endTradingDate: query.endTradingDate,
      resolveEndTradingDate: query.resolveEndTradingDate,
      days: query.days,
      signal: this.requestSignal(query.signal),
    })
    this.throwIfDestroyed()
    const value = {
      source: provider.source.id,
      instrument,
      range,
    }
    this.timeShareRanges.set(key, value)
    this.recordEntry({ kind: 'timeShareRanges', key, bytes: estimateBytes(value) })
    return value
  }

  /** 清空缓存并取消旧查询，迟到响应不得重新恢复已清空的数据。 */
  clear(): void {
    this.lifecycleAbortController.abort()
    if (!this.destroyed) this.lifecycleAbortController = new AbortController()
    this.bars.clear()
    this.timeShares.clear()
    this.timeShareRanges.clear()
    this.pending.clear()
    this.entries.clear()
    this.usedBytes = 0
    this.publishStats()
  }

  /** 更新缓存上限；降低上限时立即按 LRU 淘汰已缓存条目。 */
  setMaxBytes(maxBytes: number): void {
    if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
      throw new TypeError('[MarketDataCache] maxBytes must be a positive safe integer')
    }
    this.maxBytes = maxBytes
    this.evictToLimit()
    this.publishStats()
  }

  /** 销毁图表实例缓存，中止请求并阻止异步响应回写。 */
  destroy(): void {
    if (this.destroyed) return
    this.unsubscribeRegistry()
    this.destroyed = true
    this.lifecycleAbortController.abort()
    this.clear()
  }

  /** 确保一页请求的根数可从缓存命中，未命中时等待已有请求后重新判断。 */
  private async ensurePage(key: string, query: BarsCacheQuery): Promise<void> {
    const signal = this.requestSignal(query.signal)
    let completed = false
    return this.ensureQuery(this.entryId('bars', key), signal, {
      next: () =>
        completed || (this.coversPage(this.bars.get(key), query) && !this.takeTailRefresh(key, query))
          ? null
          : async () => {
              await this.fetchPage(key, { ...query, signal })
              completed = true
            },
    })
  }

  /** 所有领域共用单任务协调：等待在途请求后重新检查需求，避免复制分页请求链路。 */
  private async ensureQuery(key: string, signal: AbortSignal, plan: QueryPlan): Promise<void> {
    this.throwIfDestroyed()
    signal.throwIfAborted()
    if (!plan.next()) return
    const current = this.pending.get(key)
    if (current) {
      await current
      return this.ensureQuery(key, signal, plan)
    }
    const task = this.runQuery(signal, plan)
    this.pending.set(key, task)
    try {
      await task
    } finally {
      if (this.pending.get(key) === task) this.pending.delete(key)
    }
  }

  /** 所有领域共用分页执行；领域只生成下一步请求。 */
  private async runQuery(signal: AbortSignal, plan: QueryPlan): Promise<void> {
    for (;;) {
      signal.throwIfAborted()
      const next = plan.next()
      if (!next) break
      await next()
    }
  }

  /**
   * 窗口查询的尾页是否该回源：游标比缓存里最新一根还新时，缓存只覆盖旧时间点。
   *
   * 低周期明细按「主图末根收盘时间」取数，新 K 线进来后游标一直往前走；只按根数判断
   * 覆盖会让它永远命中旧页，依赖明细的指标（成交量分布、价值区）就停在某一根不再延伸。
   * 按序列节流，避免每次计算都回源。
   *
   * @returns 需要回源时为 true，并记录本次回源时间
   */
  private takeTailRefresh(key: string, query: BarsCacheQuery): boolean {
    if (query.beforeTimestamp === undefined) return false
    const entry = this.bars.get(key)
    const newest = entry?.data[entry.data.length - 1]?.timestamp
    if (newest === undefined || query.beforeTimestamp <= newest) return false
    const last = this.tailRefreshedAt.get(key) ?? 0
    if (Date.now() - last < TAIL_REFRESH_MS) return false
    this.tailRefreshedAt.set(key, Date.now())
    return true
  }

  /** 判断缓存是否已包含请求游标之前的根数；历史耗尽时按已有数据返回。 */
  private coversPage(entry: CacheEntry | undefined, query: BarsCacheQuery): boolean {
    if (!entry || entry.data.length === 0) return false
    // Provider 已声明无更早历史时，任何游标查询都直接返回已有数据。
    if (entry.olderData === OLDER_DATA_STATUS.EXHAUSTED) return true
    if (query.beforeTimestamp === undefined) return entry.data.length >= query.limit
    let beforeCount = 0
    for (const item of entry.data) {
      if (item.timestamp < query.beforeTimestamp) beforeCount++
    }
    return beforeCount >= query.limit
  }

  /** 单次请求一页 Provider 数据并合并进缓存；不按时间范围循环外推。 */
  private async fetchPage(key: string, query: BarsCacheQuery): Promise<void> {
    const entry = this.bars.get(key)
    const result = await this.requestPage(query, entry)
    this.throwIfDestroyed()
    query.signal?.throwIfAborted()
    const current = this.bars.get(key)
    const previous = current?.data ?? []
    let merged = mergeBars(previous, result.series.data)
    // 只重放请求期间发生的变更；普通历史页仍允许上游修正重叠数据。
    if (current !== entry) {
      const before = new Map(entry?.data.map((bar) => [bar.timestamp, bar]))
      merged = mergeBars(
        merged,
        previous.filter((bar) => before.get(bar.timestamp) !== bar),
      )
    }
    const progressed = merged.length > previous.length || previous.length === 0
    const value: CacheEntry = {
      source: result.source,
      instrument: result.instrument,
      series: {
        instrumentId: result.series.instrumentId,
        period: result.series.period,
        adjustment: result.series.adjustment,
        aggregation: result.series.aggregation,
        timezone: result.series.timezone,
        ...(result.series.volumeUnit === undefined ? {} : { volumeUnit: result.series.volumeUnit }),
      },
      data: merged,
      olderData: result.series.olderData,
    }
    this.bars.set(key, value)
    this.recordEntry({ kind: 'bars', key, bytes: estimateBytes(value) })
    if (result.series.data.length === 0 || result.series.olderData === OLDER_DATA_STATUS.EXHAUSTED)
      return
    if (!progressed) {
      throw new Error('[MarketDataCache] Provider cursor page did not advance cached coverage')
    }
  }

  /** 执行一页 Provider 请求，并在暂时失败时在缓存层重试。 */
  private async requestPage(
    query: BarsCacheQuery,
    entry: CacheEntry | undefined,
  ): Promise<BarsCacheResult> {
    const signal = this.requestSignal(query.signal)
    return this.requestWithRetry(signal, async () => {
      const result = await this.router.bars({
        preferredSource: entry?.source ?? query.source,
        instrument: entry?.instrument ?? query.instrument,
        symbol: query.symbol,
        exchange: query.exchange,
        instrumentType: query.instrumentType,
        period: query.period,
        adjustment: query.adjustment,
        aggregation: query.aggregation,
        limit: query.limit,
        ...(query.beforeTimestamp === undefined ? {} : { beforeTimestamp: query.beforeTimestamp }),
        signal,
      })
      return {
        source: result.provider.source.id,
        instrument: result.instrument,
        series: result.series,
      }
    })
  }

  /** 共用可取消的有限重试；只跳过确定性拒绝，其余失败按策略重试。 */
  private async requestWithRetry<T>(signal: AbortSignal, request: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      signal.throwIfAborted()
      try {
        const result = await request()
        signal.throwIfAborted()
        return result
      } catch (error) {
        signal.throwIfAborted()
        if (!isRetryableFetchError(error) || attempt >= FETCH_TOTAL_ATTEMPTS) throw error
        await waitForRetry(retryBackoffMs(attempt), signal)
      }
    }
  }

  /** 在调用方取消与图表销毁之间合并请求取消信号。 */
  private requestSignal(signal: AbortSignal | undefined): AbortSignal {
    return signal
      ? AbortSignal.any([signal, this.lifecycleAbortController.signal])
      : this.lifecycleAbortController.signal
  }

  /** 记录或更新条目大小，并在写入后淘汰最久未访问的其他缓存条目。 */
  private recordEntry(entry: CacheEntryMetadata): void {
    const id = this.entryId(entry.kind, entry.key)
    const previous = this.entries.get(id)
    if (previous) {
      this.usedBytes -= previous.bytes
      this.entries.delete(id)
    }
    this.entries.set(id, entry)
    this.usedBytes += entry.bytes
    this.evictToLimit(id)
    this.publishStats()
  }

  /** 将命中的条目移动到 LRU 队尾。 */
  private touchEntry(kind: CacheEntryKind, key: string): void {
    const id = this.entryId(kind, key)
    const entry = this.entries.get(id)
    if (!entry) return
    this.entries.delete(id)
    this.entries.set(id, entry)
  }

  /** 超出上限时淘汰最久未访问条目；刚写入的单项允许超过上限以保证本次查询可返回。 */
  private evictToLimit(excludedId?: string, incomingBytes = 0): void {
    while (this.usedBytes + incomingBytes > this.maxBytes) {
      const candidate = [...this.entries.entries()].find(([id]) => id !== excludedId)
      if (!candidate) return
      const [id, entry] = candidate
      this.entries.delete(id)
      this.usedBytes -= entry.bytes
      if (entry.kind === 'bars') this.bars.delete(entry.key)
      else if (entry.kind === 'timeShares') this.timeShares.delete(entry.key)
      else this.timeShareRanges.delete(entry.key)
    }
  }

  /** 构造跨缓存类别唯一的 LRU 条目 ID。 */
  private entryId(kind: CacheEntryKind, key: string): string {
    return `${kind}:${key}`
  }

  /** 发布缓存使用量的不可变快照。 */
  private publishStats(): void {
    this.statsSignal.set({
      usedBytes: this.usedBytes,
      maxBytes: this.maxBytes,
      entryCount: this.entries.size,
    })
  }

  /** 防止图表销毁后读取或写入实例级缓存。 */
  private throwIfDestroyed(): void {
    if (this.destroyed) this.lifecycleAbortController.signal.throwIfAborted()
  }
}
