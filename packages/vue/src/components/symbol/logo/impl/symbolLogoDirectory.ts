/**
 * 远程品种矢量图标目录：按市场将同微任务内的品种请求合并为单次批量查询，
 * 结果缓存于内存与 sessionStorage，避免搜索弹窗与自选列表逐行发起请求。
 */
import type { InjectionKey } from 'vue'
import type { ScannerMarket, ScannerTickerTarget, SymbolLogoDirectory } from '../types.js'
import { tradingViewLogoUrl } from './resolveSymbolLogo.js'

const SCANNER_BASE = 'https://scanner.tradingview.com'
const STORAGE_KEY = '@363045841yyt/klinechart/symbol-logos/v1'
const MAX_CACHE_ENTRIES = 500
const MAX_BATCH_SIZE = 80

export interface SymbolLogoStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
}

export interface CreateSymbolLogoDirectoryOptions {
  /** 网络获取实现；省略或为 null 时仅使用缓存而不发起远程请求。 */
  readonly fetchImpl?: typeof fetch | null
  readonly storage?: SymbolLogoStorage | null
}

function targetKey(target: ScannerTickerTarget): string {
  return `${target.market}|${target.ticker}`
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function readStoredEntries(storage: SymbolLogoStorage | null | undefined): Map<string, string> {
  const entries = new Map<string, string>()
  if (!storage) return entries
  try {
    const raw = storage.getItem(STORAGE_KEY)
    if (!raw) return entries
    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed)) return entries
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') entries.set(key, value)
    }
  } catch {
    // 浏览器隐私模式或损坏缓存静默退回纯内存缓存。
  }
  return entries
}

function writeStoredEntries(
  storage: SymbolLogoStorage | null | undefined,
  cache: ReadonlyMap<string, string>,
): void {
  if (!storage) return
  try {
    const recent = [...cache.entries()].slice(-MAX_CACHE_ENTRIES)
    storage.setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(recent)))
  } catch {
    // 配额满时保留内存缓存即可。
  }
}

/** 解析 TradingView scanner 返回的 `{ data: [{ s: "SSE:600519", d: ["moutai"] }] }`。 */
function decodeScannerResponse(payload: unknown): Map<string, string> {
  const resolved = new Map<string, string>()
  if (!isRecord(payload) || !Array.isArray(payload.data)) return resolved
  for (const row of payload.data) {
    if (!isRecord(row) || typeof row.s !== 'string' || !Array.isArray(row.d)) continue
    const rawLogoId = row.d[0]
    if (typeof rawLogoId !== 'string') continue
    const url = tradingViewLogoUrl(rawLogoId)
    if (url) resolved.set(row.s.toUpperCase(), url)
  }
  return resolved
}

export function createSymbolLogoDirectory(
  options: CreateSymbolLogoDirectoryOptions = {},
): SymbolLogoDirectory {
  const cache = readStoredEntries(options.storage)
  const inflight = new Map<string, Promise<string | null>>()
  const queued = new Map<ScannerMarket, Map<string, Array<(url: string | null) => void>>>()
  let flushScheduled = false

  function scheduleFlush(): void {
    if (flushScheduled) return
    flushScheduled = true
    queueMicrotask(() => {
      flushScheduled = false
      for (const [market, tickers] of queued.entries()) {
        queued.delete(market)
        void flushMarket(market, tickers)
      }
    })
  }

  async function flushMarket(
    market: ScannerMarket,
    pending: ReadonlyMap<string, ReadonlyArray<(url: string | null) => void>>,
  ): Promise<void> {
    const fetchImpl = options.fetchImpl
    const allTickers = [...pending.keys()]
    if (!fetchImpl || allTickers.length === 0) {
      for (const resolvers of pending.values()) {
        for (const resolve of resolvers) resolve(null)
      }
      return
    }

    for (let offset = 0; offset < allTickers.length; offset += MAX_BATCH_SIZE) {
      const slice = allTickers.slice(offset, offset + MAX_BATCH_SIZE)
      let hits = new Map<string, string>()
      let succeeded = false
      try {
        // 不附带自定义 Content-Type 头：字符串 body 默认走 CORS 安全白名单的 text/plain;charset=UTF-8，
        // 避免触发浏览器 OPTIONS 预检（上游 Access-Control-Allow-Headers 仅放行 Referer,Accept）。
        const response = await fetchImpl(`${SCANNER_BASE}/${market}/scan`, {
          method: 'POST',
          credentials: 'omit',
          body: JSON.stringify({
            symbols: { tickers: slice },
            columns: ['logoid'],
          }),
        })
        if (response.ok) {
          hits = decodeScannerResponse(await response.json())
          succeeded = true
        }
      } catch {
        succeeded = false
      }

      for (const ticker of slice) {
        const key = `${market}|${ticker}`
        const url = hits.get(ticker.toUpperCase()) ?? null
        // 请求成功但无 logoid 时记为空串负缓存，避免重复查询冷门代码；网络失败则允许下次重试。
        if (succeeded) {
          cache.set(key, url ?? '')
        }
        inflight.delete(key)
        for (const resolve of pending.get(ticker) ?? []) {
          resolve(url)
        }
      }
      if (succeeded) writeStoredEntries(options.storage, cache)
    }
  }

  return {
    peek(target) {
      const hit = cache.get(targetKey(target))
      if (hit === undefined) return undefined
      return hit === '' ? null : hit
    },
    lookup(target) {
      const normalized: ScannerTickerTarget = {
        market: target.market,
        ticker: target.ticker.trim().toUpperCase(),
      }
      const key = targetKey(normalized)
      const cached = cache.get(key)
      if (cached !== undefined) return Promise.resolve(cached === '' ? null : cached)
      if (!options.fetchImpl) return Promise.resolve(null)

      const running = inflight.get(key)
      if (running) return running

      const promise = new Promise<string | null>((resolve) => {
        let bucket = queued.get(normalized.market)
        if (!bucket) {
          bucket = new Map()
          queued.set(normalized.market, bucket)
        }
        const resolvers = bucket.get(normalized.ticker) ?? []
        resolvers.push(resolve)
        bucket.set(normalized.ticker, resolvers)
        scheduleFlush()
      })
      inflight.set(key, promise)
      return promise
    },
  }
}

export const SYMBOL_LOGO_DIRECTORY_KEY: InjectionKey<SymbolLogoDirectory> = Symbol(
  'klinechart.symbolLogoDirectory',
)

let defaultBrowserDirectory: SymbolLogoDirectory | null = null

/** 浏览器运行时共享目录；测试环境默认关闭隐式外网请求，由测试显式注入 fetchImpl。 */
export function useDefaultSymbolLogoDirectory(): SymbolLogoDirectory {
  if (defaultBrowserDirectory) return defaultBrowserDirectory
  const isBrowserRuntime =
    typeof window !== 'undefined' &&
    typeof window.fetch === 'function' &&
    !('__vitest_worker__' in globalThis)
  let storage: SymbolLogoStorage | null = null
  if (isBrowserRuntime) {
    try {
      storage = window.sessionStorage
    } catch {
      storage = null
    }
  }
  defaultBrowserDirectory = createSymbolLogoDirectory({
    fetchImpl: isBrowserRuntime ? window.fetch.bind(window) : null,
    storage,
  })
  return defaultBrowserDirectory
}
