/**
 * HTTP 批量扫描筛选器适配器：
 * 通过单次 CORS-simple 请求批量拉取资产池多因子指标（最新价、涨跌幅、成交额、RSI14、SMA20、量比），
 * 带 TTL 缓存并在网络不可达时优雅降级至内置基准快照。
 */
import type {
  MarketHeatmapTree,
  MarketScreenerSource,
  ScreenerAssetPoolId,
  ScreenerLiveOverride,
  ScreenerPage,
  ScreenerQuery,
  ScreenerSeedInstrument,
} from '../types.js'
import {
  buildMarketHeatmapTree,
  filterAndSortScreenerRows,
  materializeScreenerRows,
} from './createInMemoryScreenerSource.js'
import { buildScreenerSparkline, SCREENER_POOL_SEEDS } from './screenerSeeds.js'

/** HTTP 批量扫描适配器配置。 */
export interface ScannerHttpScreenerOptions {
  readonly baseUrl?: string
  readonly ttlMs?: number
  readonly fetchImpl?: typeof fetch
  readonly now?: () => number
  readonly seedsByPool?: Readonly<
    Record<ScreenerAssetPoolId, ReadonlyArray<ScreenerSeedInstrument>>
  >
}

function formatTurnover(
  pool: ScreenerAssetPoolId,
  valueTraded: number,
): { readonly score: number; readonly label: string } | null {
  if (!Number.isFinite(valueTraded) || valueTraded <= 0) return null
  const yi = valueTraded / 1e8
  const prefix = pool === 'cn' ? '' : '$'
  const formatted = yi >= 100 ? `${Math.round(yi)}` : yi >= 10 ? yi.toFixed(1) : yi.toFixed(2)
  return { score: yi, label: `${prefix}${formatted}亿` }
}

function scannerConfigForPool(pool: ScreenerAssetPoolId): {
  readonly market: 'china' | 'crypto' | 'america'
  readonly tickerOf: (seed: ScreenerSeedInstrument) => string
} {
  if (pool === 'cn') {
    return {
      market: 'china',
      tickerOf: (seed) => `${seed.exchange === 'SH' ? 'SSE' : 'SZSE'}:${seed.symbol}`,
    }
  }
  if (pool === 'crypto') {
    return {
      market: 'crypto',
      tickerOf: (seed) => `BINANCE:${seed.symbol}`,
    }
  }
  return {
    market: 'america',
    tickerOf: (seed) => `${seed.exchange}:${seed.symbol}`,
  }
}

/**
 * 创建带 HTTP 批量水合与离线优雅降级的筛选器数据源。
 */
export function createScannerHttpScreenerSource(
  options: ScannerHttpScreenerOptions = {},
): MarketScreenerSource {
  const baseUrl = (options.baseUrl ?? 'https://scanner.tradingview.com').replace(/\/+$/, '')
  const ttlMs = options.ttlMs ?? 30_000
  const now = options.now ?? Date.now
  const seedsByPool = options.seedsByPool ?? SCREENER_POOL_SEEDS
  const fetchFn = options.fetchImpl ?? (typeof fetch === 'function' ? fetch : undefined)

  const overridesByPool: Record<ScreenerAssetPoolId, Record<string, ScreenerLiveOverride>> = {
    cn: {},
    crypto: {},
    us: {},
  }
  const hydratedAt: Partial<Record<ScreenerAssetPoolId, number>> = {}

  async function ensurePoolHydrated(
    pool: ScreenerAssetPoolId,
    forceRefresh = false,
    signal?: AbortSignal,
  ): Promise<boolean> {
    const seeds = seedsByPool[pool] ?? []
    if (!fetchFn || seeds.length === 0) return Object.keys(overridesByPool[pool]).length > 0
    const lastHydrated = hydratedAt[pool]
    if (!forceRefresh && lastHydrated !== undefined && now() - lastHydrated < ttlMs) {
      return Object.keys(overridesByPool[pool]).length > 0
    }

    const { market, tickerOf } = scannerConfigForPool(pool)
    const byTicker = new Map<string, ScreenerSeedInstrument>()
    const tickers: string[] = []
    for (const seed of seeds) {
      const ticker = tickerOf(seed)
      byTicker.set(ticker, seed)
      tickers.push(ticker)
    }

    try {
      const response = await fetchFn(`${baseUrl}/${market}/scan`, {
        method: 'POST',
        credentials: 'omit',
        body: JSON.stringify({
          symbols: { tickers, query: { types: [] } },
          columns: ['close', 'change', 'Value.Traded', 'RSI', 'SMA20', 'relative_volume_10d_calc'],
        }),
        ...(signal ? { signal } : {}),
      })
      if (!response.ok || signal?.aborted) {
        return Object.keys(overridesByPool[pool]).length > 0
      }
      const raw: unknown = await response.json()
      if (
        signal?.aborted ||
        typeof raw !== 'object' ||
        raw === null ||
        !('data' in raw) ||
        !Array.isArray(raw.data)
      ) {
        return Object.keys(overridesByPool[pool]).length > 0
      }

      const nextBatch: Record<string, ScreenerLiveOverride> = {}
      for (const item of raw.data) {
        if (typeof item !== 'object' || item === null) continue
        const ticker = 's' in item && typeof item.s === 'string' ? item.s : undefined
        const cols: ReadonlyArray<unknown> | undefined =
          'd' in item && Array.isArray(item.d) ? item.d : undefined
        const seed = ticker ? byTicker.get(ticker) : undefined
        if (!seed || !cols) continue
        const price = cols[0]
        if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) continue
        const changePct =
          typeof cols[1] === 'number' && Number.isFinite(cols[1]) ? cols[1] : seed.baseChangePct
        const traded =
          typeof cols[2] === 'number' && Number.isFinite(cols[2])
            ? formatTurnover(pool, cols[2])
            : null
        const rsi14 =
          typeof cols[3] === 'number' && Number.isFinite(cols[3]) ? cols[3] : seed.baseRsi
        const sma20 =
          typeof cols[4] === 'number' && Number.isFinite(cols[4]) && cols[4] > 0 ? cols[4] : 0
        const ma20DevPct = sma20 > 0 ? ((price - sma20) / sma20) * 100 : seed.baseMaDev
        const relVol =
          typeof cols[5] === 'number' && Number.isFinite(cols[5]) && cols[5] > 0
            ? cols[5]
            : Math.abs(changePct) >= 2
              ? 1.45
              : 1.05
        nextBatch[seed.id] = {
          price,
          changePct,
          ...(traded ? { turnoverScore: traded.score, turnoverLabel: traded.label } : {}),
          rsi14,
          ma20DevPct,
          relVol,
          sparkline: buildScreenerSparkline(price, changePct, seed.weight),
        }
      }

      if (Object.keys(nextBatch).length > 0) {
        overridesByPool[pool] = { ...overridesByPool[pool], ...nextBatch }
        hydratedAt[pool] = now()
      }
      return Object.keys(overridesByPool[pool]).length > 0
    } catch {
      // 网络受限或离线时静默降级至已缓存或静态基准快照
      return Object.keys(overridesByPool[pool]).length > 0
    }
  }

  return {
    capability: {
      pools: ['cn', 'crypto', 'us'],
      supportsHeatmap: true,
    },
    async query(request: ScreenerQuery): Promise<ScreenerPage> {
      const liveHydrated = await ensurePoolHydrated(
        request.pool,
        request.forceRefresh,
        request.signal,
      )
      const seeds = seedsByPool[request.pool] ?? []
      const materialized = materializeScreenerRows(seeds, overridesByPool[request.pool])
      const rows = filterAndSortScreenerRows(materialized, request)
      return {
        pool: request.pool,
        rows,
        total: rows.length,
        liveHydrated,
      }
    },
    async heatmap(request): Promise<MarketHeatmapTree> {
      await ensurePoolHydrated(request.pool, request.forceRefresh, request.signal)
      const seeds = seedsByPool[request.pool] ?? []
      const materialized = materializeScreenerRows(seeds, overridesByPool[request.pool])
      return buildMarketHeatmapTree(materialized, request.keyword)
    },
  }
}
