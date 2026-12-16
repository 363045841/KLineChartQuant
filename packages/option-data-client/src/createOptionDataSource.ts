/**
 * 期权数据源适配器：把采集器的 V2 扩展 HTTP 映射成 core 的 OptionDataSource。
 *
 * 只做协议翻译、请求合并、短 TTL 缓存、失败降级为 status，不进入 core；
 * 品种映射是宿主显式配置，不做前缀猜测。
 */
import type { MarketDataSource, OptionDataSource } from '@363045841yyt/klinechart-core/market-data'
import type {
  OptionChainData,
  OptionChainRequest,
  OptionDataStatus,
  OptionIvHistoryData,
  OptionIvHistoryRequest,
  OptionMetricsData,
  OptionMetricsRequest,
  OptionResolution,
  OptionSurface,
} from '@363045841yyt/klinechart-plot-contracts'

/** 适配器配置。 */
export interface OptionDataSourceOptions {
  /** 采集器 V2 只读服务地址，例如 http://localhost:8095 */
  readonly baseUrl: string
  /** 数据源 id；缺省 option-data */
  readonly id?: string
  /** 数据源显示名 */
  readonly name?: string
  /** 可注入 fetch；缺省使用全局 fetch */
  readonly fetch?: typeof globalThis.fetch
  /** 显式品种映射；缺省使用内置表 BTCUSDT → BTC 等 */
  readonly resolveUnderlying?: (symbol: string) => string | null
  /** 缓存有效期（毫秒）；缺省 30 秒 */
  readonly cacheTtlMs?: number
  /** 时钟（毫秒），测试注入 */
  readonly now?: () => number
  /** 传输/解析失败的诊断回调；不改变返回语义 */
  readonly onError?: (error: unknown) => void
}

/** 适配器无法完成请求时抛出的内部错误。 */
class OptionDataRequestError extends Error {
  constructor(
    readonly code: 'HTTP_ERROR' | 'INVALID_RESPONSE' | 'NO_FETCH',
    message: string,
  ) {
    super(message)
    this.name = 'OptionDataRequestError'
  }
}

interface InFlight<T> {
  readonly promise: Promise<T>
  readonly controller: AbortController
  readonly state: { settled: boolean }
  waiters: number
}

interface Resource<T> {
  load(url: string, signal?: AbortSignal): Promise<T>
  cached(url: string): T | undefined
}

const SURFACES: readonly OptionSurface[] = ['chain', 'metrics', 'ivHistory']

/** 默认品种 → 期权标的显式表；与采集器的 resolve 表一致。 */
const DEFAULT_UNDERLYING: ReadonlyMap<string, string> = new Map([
  ['BTCUSDT', 'BTC'],
  ['ETHUSDT', 'ETH'],
  ['SOLUSDT', 'SOL'],
  ['BNBUSDT', 'BNB'],
  ['XRPUSDT', 'XRP'],
])

/** 默认解析：去空白、大写、去永续后缀 .P；未登记返回 null。 */
function defaultResolveUnderlying(symbol: string): string | null {
  const code = symbol.trim().toUpperCase()
  const bare = code.endsWith('.P') ? code.slice(0, -'.P'.length) : code
  return DEFAULT_UNDERLYING.get(bare) ?? null
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isResolution(value: unknown): value is OptionResolution {
  return value === 'minute' || value === 'hour' || value === 'day'
}

function isStatus(value: unknown): value is OptionDataStatus {
  return value === 'ok' || value === 'stale' || value === 'unavailable'
}

/** V2 成功信封的 data；错误信封与缺失 data 都按无效响应处理。 */
async function fetchEnvelopeData(
  url: string,
  fetchImpl: typeof globalThis.fetch,
  signal: AbortSignal,
): Promise<unknown> {
  const response = await fetchImpl(url, {
    method: 'GET',
    headers: { accept: 'application/json' },
    signal,
  })
  if (!response.ok) {
    throw new OptionDataRequestError('HTTP_ERROR', `Option data request failed: ${response.status}`)
  }
  const body: unknown = await response.json()
  if (!isRecord(body) || !isRecord(body.data)) {
    throw new OptionDataRequestError('INVALID_RESPONSE', 'Option data response is missing data')
  }
  return body.data
}

function isMetricsData(value: unknown): value is OptionMetricsData {
  return (
    isRecord(value) &&
    typeof value.underlying === 'string' &&
    isResolution(value.resolution) &&
    Array.isArray(value.rows) &&
    typeof value.truncated === 'boolean' &&
    isStatus(value.status)
  )
}

function isIvHistoryData(value: unknown): value is OptionIvHistoryData {
  return (
    isRecord(value) &&
    typeof value.underlying === 'string' &&
    Array.isArray(value.rows) &&
    typeof value.truncated === 'boolean' &&
    isStatus(value.status)
  )
}

function isChainData(value: unknown): value is OptionChainData {
  return (
    isRecord(value) &&
    typeof value.underlying === 'string' &&
    (value.capturedAt === null || typeof value.capturedAt === 'number') &&
    (value.venue === null || value.venue === 'deribit' || value.venue === 'binance') &&
    (value.underlyingPrice === null || typeof value.underlyingPrice === 'number') &&
    Array.isArray(value.contracts) &&
    typeof value.truncated === 'boolean' &&
    isStatus(value.status)
  )
}

/**
 * 创建单个读面的请求资源：短 TTL 缓存 + 同 URL 单飞 + 调用方取消防护。
 *
 * 单个调用方取消只结束自己的等待；无等待者后共享请求才中止。共享请求的结果
 * 写入缓存，失败不覆盖旧缓存（由调用方决定是否返回 stale）。
 */
function createResource<T>(
  fetchImpl: typeof globalThis.fetch,
  parse: (value: unknown) => value is T,
  now: () => number,
  ttlMs: number,
): Resource<T> {
  const cache = new Map<string, { value: T; storedAt: number }>()
  const inflight = new Map<string, InFlight<T>>()

  function abortError(): Error {
    return new DOMException('Option data request aborted', 'AbortError')
  }

  return {
    async load(url, signal) {
      const cached = cache.get(url)
      if (cached !== undefined && now() - cached.storedAt < ttlMs) return cached.value
      let active = inflight.get(url)
      if (active === undefined) {
        const controller = new AbortController()
        const state = { settled: false }
        const promise = (async () => {
          const data = await fetchEnvelopeData(url, fetchImpl, controller.signal)
          if (!parse(data)) {
            throw new OptionDataRequestError('INVALID_RESPONSE', 'Option data payload is malformed')
          }
          cache.set(url, { value: data, storedAt: now() })
          return data
        })().finally(() => {
          state.settled = true
          inflight.delete(url)
        })
        active = { promise, controller, state, waiters: 0 }
        inflight.set(url, active)
      }
      active.waiters += 1
      if (signal === undefined) {
        return active.promise.finally(() => {
          active.waiters -= 1
        })
      }
      return new Promise<T>((resolve, reject) => {
        let done = false
        const finish = () => {
          if (done) return false
          done = true
          active.waiters -= 1
          signal.removeEventListener('abort', onAbort)
          return true
        }
        const onAbort = () => {
          if (!finish()) return
          if (active.waiters === 0 && !active.state.settled) active.controller.abort()
          reject(abortError())
        }
        if (signal.aborted) {
          onAbort()
          return
        }
        signal.addEventListener('abort', onAbort, { once: true })
        active.promise.then(
          (value) => {
            if (finish()) resolve(value)
          },
          (error: unknown) => {
            if (finish()) reject(error)
          },
        )
      })
    },
    cached(url) {
      return cache.get(url)?.value
    },
  }
}

function isAbort(error: unknown, signal: AbortSignal | undefined): boolean {
  if (signal?.aborted) return true
  return error instanceof DOMException && error.name === 'AbortError'
}

/** 追加仅包含已提供字段的查询串。 */
function withQuery(path: string, values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined) params.set(key, String(value))
  }
  const query = params.toString()
  return query === '' ? path : `${path}?${query}`
}

/** 创建期权数据源；返回可直接 registerDataSource 的纯期权源。 */
export function createOptionDataSource(options: OptionDataSourceOptions): MarketDataSource {
  const base = new URL(options.baseUrl)
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new TypeError('Option data baseUrl must be http or https')
  }
  if (!base.pathname.endsWith('/')) base.pathname += '/'
  const fetchImpl =
    options.fetch ??
    (typeof globalThis.fetch === 'function' ? globalThis.fetch.bind(globalThis) : undefined)
  if (typeof fetchImpl !== 'function') {
    throw new OptionDataRequestError('NO_FETCH', 'Option data adapter requires fetch')
  }
  const now = options.now ?? Date.now
  const ttlMs = options.cacheTtlMs ?? 30_000
  const resolveUnderlying = options.resolveUnderlying ?? defaultResolveUnderlying
  const onError = options.onError
  const urlOf = (path: string) => new URL(path, base).toString()

  const metrics = createResource<OptionMetricsData>(fetchImpl, isMetricsData, now, ttlMs)
  const ivHistory = createResource<OptionIvHistoryData>(fetchImpl, isIvHistoryData, now, ttlMs)
  const chain = createResource<OptionChainData>(fetchImpl, isChainData, now, ttlMs)

  const option: OptionDataSource = {
    resolveUnderlying,
    async readMetrics(
      request: OptionMetricsRequest,
      signal?: AbortSignal,
    ): Promise<OptionMetricsData> {
      const url = urlOf(
        withQuery('options/metrics', {
          underlying: request.underlying,
          resolution: request.resolution,
          days: request.days,
          limit: request.limit,
        }),
      )
      const resolution = request.resolution ?? 'minute'
      try {
        return await metrics.load(url, signal)
      } catch (error) {
        if (isAbort(error, signal)) throw error
        onError?.(error)
        const stale = metrics.cached(url)
        if (stale !== undefined) return { ...stale, status: 'stale' }
        return {
          underlying: request.underlying,
          resolution,
          rows: [],
          truncated: false,
          status: 'unavailable',
        }
      }
    },
    async readIvHistory(
      request: OptionIvHistoryRequest,
      signal?: AbortSignal,
    ): Promise<OptionIvHistoryData> {
      const url = urlOf(
        withQuery('options/iv-history', {
          underlying: request.underlying,
          days: request.days,
        }),
      )
      try {
        return await ivHistory.load(url, signal)
      } catch (error) {
        if (isAbort(error, signal)) throw error
        onError?.(error)
        const stale = ivHistory.cached(url)
        if (stale !== undefined) return { ...stale, status: 'stale' }
        return { underlying: request.underlying, rows: [], truncated: false, status: 'unavailable' }
      }
    },
    async readChain(
      request: OptionChainRequest,
      signal?: AbortSignal,
    ): Promise<OptionChainData> {
      const url = urlOf(
        withQuery('options/chain', {
          underlying: request.underlying,
          expiry: request.expiry,
          asOf: request.asOf,
          strikeMin: request.strikeMin,
          strikeMax: request.strikeMax,
          limit: request.limit,
        }),
      )
      try {
        return await chain.load(url, signal)
      } catch (error) {
        if (isAbort(error, signal)) throw error
        onError?.(error)
        const stale = chain.cached(url)
        if (stale !== undefined) return { ...stale, status: 'stale' }
        return {
          underlying: request.underlying,
          capturedAt: null,
          venue: null,
          underlyingPrice: null,
          contracts: [],
          truncated: false,
          status: 'unavailable',
        }
      }
    },
  }

  return {
    id: options.id ?? 'option-data',
    name: options.name ?? 'Option data',
    capabilities: {
      instrumentTypes: ['crypto'],
      option: { surfaces: SURFACES },
    },
    option,
  }
}
