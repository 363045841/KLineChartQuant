import { describe, expect, it, vi } from 'vitest'
import { KLineChartError } from '@/errors'
import { MarketDataCache } from '../buffer/impl/marketDataCache'
import { MarketDataProviderRegistry } from '../provider/registry'

function bar(timestamp: number) {
  return { timestamp, open: 1, high: 2, low: 0, close: 1, volume: 1 }
}

function page(
  data: Array<ReturnType<typeof bar>>,
  olderData: 'available' | 'exhausted' = 'exhausted',
) {
  return {
    instrumentId: 'test:BTCUSDT',
    period: 'D' as const,
    adjustment: 'none' as const,
    aggregation: 'original' as const,
    timezone: 'UTC',
    data,
    olderData,
  }
}

function createCache(
  fetch: (beforeTimestamp?: number, signal?: AbortSignal) => Promise<ReturnType<typeof page>>,
) {
  const registry = new MarketDataProviderRegistry()
  const instrument = {
    id: 'test:BTCUSDT',
    source: 'test',
    symbol: 'BTCUSDT',
    name: 'Bitcoin',
    instrumentType: 'crypto' as const,
    exchange: 'BINANCE',
    capabilities: { bars: { periods: ['D'] as const, adjustments: ['none'] as const } },
  }
  registry.register({
    source: {
      id: 'test',
      displayName: 'Test',
      capabilities: {
        instrumentTypes: ['crypto'],
        bars: { periods: ['D'], adjustments: ['none'] },
      },
    },
    probe: async () => ({ status: 'online', checkedAt: 1 }),
    catalog: { search: async () => [instrument] },
    bars: { fetch: ({ beforeTimestamp, signal }) => fetch(beforeTimestamp, signal) },
  })
  return { cache: new MarketDataCache(registry, () => []), instrument }
}

function query(overrides: { limit?: number; beforeTimestamp?: number } = {}) {
  return {
    source: 'test',
    symbol: 'BTCUSDT',
    exchange: 'BINANCE',
    instrumentType: 'crypto' as const,
    period: 'D' as const,
    adjustment: 'none' as const,
    aggregation: 'original' as const,
    limit: overrides.limit ?? 100,
    ...(overrides.beforeTimestamp === undefined
      ? {}
      : { beforeTimestamp: overrides.beforeTimestamp }),
  }
}

describe('MarketDataCache', () => {
  it('serves a repeated latest page from the same in-memory snapshot', async () => {
    const fetch = vi.fn(async () => page([bar(20), bar(30)]))
    const { cache } = createCache(fetch)

    const first = await cache.queryBars(query())
    const repeated = await cache.queryBars(query())

    expect(fetch).toHaveBeenCalledOnce()
    expect(first.series.data.map((item) => item.timestamp)).toEqual([20, 30])
    expect(repeated.series.data.map((item) => item.timestamp)).toEqual([20, 30])
  })

  it('does not retry deterministic rejections', async () => {
    const fetch = vi.fn(async () => {
      throw new KLineChartError('UNSUPPORTED_CAPABILITY', 'unsupported')
    })
    const { cache } = createCache(fetch)

    await expect(cache.queryBars(query())).rejects.toMatchObject({
      code: 'UNSUPPORTED_CAPABILITY',
    })
    expect(fetch).toHaveBeenCalledOnce()
  })

  it('evicts the least recently used entry when the configured memory limit is exceeded', async () => {
    const fetch = vi.fn(async () => page([bar(30)]))
    const { cache, instrument } = createCache(fetch)
    const ethQuery = {
      ...query(),
      symbol: 'ETHUSDT',
      instrument: { ...instrument, id: 'test:ETHUSDT', symbol: 'ETHUSDT' },
    }
    const solQuery = {
      ...query(),
      symbol: 'SOLUSDT',
      instrument: { ...instrument, id: 'test:SOLUSDT', symbol: 'SOLUSDT' },
    }

    await cache.queryBars(query())
    await cache.queryBars(ethQuery)
    cache.setMaxBytes(cache.stats.peek().usedBytes)
    await cache.queryBars(query())
    await cache.queryBars(solQuery)
    await cache.queryBars(query())
    await cache.queryBars(ethQuery)

    expect(fetch).toHaveBeenCalledTimes(4)
    expect(cache.stats.peek()).toMatchObject({ maxBytes: expect.any(Number), entryCount: 2 })
  })

  it('requests an older page when the caller supplies a timestamp cursor', async () => {
    const fetch = vi.fn(async (beforeTimestamp?: number) =>
      beforeTimestamp === undefined
        ? page([bar(20), bar(30)], 'available')
        : page([bar(10), bar(15)]),
    )
    const { cache } = createCache(fetch)

    const latest = await cache.queryBars(query({ limit: 2 }))
    const older = await cache.queryBars(query({ limit: 2, beforeTimestamp: 20 }))

    expect(fetch).toHaveBeenNthCalledWith(1, undefined, expect.any(AbortSignal))
    expect(fetch).toHaveBeenNthCalledWith(2, 20, expect.any(AbortSignal))
    expect(latest.series.data.map((item) => item.timestamp)).toEqual([20, 30])
    expect(older.series.data.map((item) => item.timestamp)).toEqual([10, 15])
  })

  it('serves a timestamp-cursor page from cache when enough older bars are already merged', async () => {
    const fetch = vi.fn(async (beforeTimestamp?: number) =>
      beforeTimestamp === undefined
        ? page([bar(10), bar(20), bar(30)], 'available')
        : page([bar(5)]),
    )
    const { cache } = createCache(fetch)

    await cache.queryBars(query({ limit: 3 }))
    const fetched = await cache.queryBars(query({ limit: 2, beforeTimestamp: 20 }))
    const cached = await cache.queryBars(query({ limit: 1, beforeTimestamp: 10 }))

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetched.series.data.map((item) => item.timestamp)).toEqual([5, 10])
    expect(cached.series.data.map((item) => item.timestamp)).toEqual([5])
  })

  it('merges an unordered overlapping page and preserves the upstream correction', async () => {
    const corrected = { ...bar(20), close: 9 }
    const fetch = vi.fn(async (beforeTimestamp?: number) =>
      beforeTimestamp === undefined
        ? page([bar(30), bar(20)], 'available')
        : page([bar(15), corrected, bar(10)]),
    )
    const { cache } = createCache(fetch)

    await cache.queryBars(query({ limit: 2 }))
    await cache.queryBars(query({ limit: 3, beforeTimestamp: 31 }))
    const merged = await cache.queryBars(query({ limit: 4 }))

    expect(merged.series.data.map((item) => item.timestamp)).toEqual([10, 15, 20, 30])
    expect(merged.series.data.find((item) => item.timestamp === 20)?.close).toBe(9)
  })

  it('deduplicates concurrent requests for one series page', async () => {
    let resolveFetch!: (value: ReturnType<typeof page>) => void
    const fetch = vi.fn(
      () =>
        new Promise<ReturnType<typeof page>>((resolve) => {
          resolveFetch = resolve
        }),
    )
    const { cache } = createCache(fetch)

    const first = cache.queryBars(query({ limit: 10 }))
    const second = cache.queryBars(query({ limit: 10 }))
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    resolveFetch(page([bar(30)]))
    await expect(Promise.all([first, second])).resolves.toHaveLength(2)

    expect(fetch).toHaveBeenCalledOnce()
  })

  it('aborts active requests and rejects new queries after destruction', async () => {
    const fetch = vi.fn(
      (_before?: number, signal?: AbortSignal) =>
        new Promise<ReturnType<typeof page>>((_, reject) => {
          signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
        }),
    )
    const { cache } = createCache(fetch)

    const pending = cache.queryBars(query({ limit: 10 }))
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    cache.destroy()

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    await expect(cache.queryBars(query({ limit: 10 }))).rejects.toMatchObject({
      name: 'AbortError',
    })
  })

  it('rejects a late provider response after destruction without restoring the cache', async () => {
    let resolveFetch!: (value: ReturnType<typeof page>) => void
    const fetch = vi.fn(
      () =>
        new Promise<ReturnType<typeof page>>((resolve) => {
          resolveFetch = resolve
        }),
    )
    const { cache } = createCache(fetch)

    const pending = cache.queryBars(query({ limit: 10 }))
    await vi.waitFor(() => expect(fetch).toHaveBeenCalledOnce())
    cache.destroy()
    resolveFetch(page([bar(30)]))

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })

  it('rejects a non-advancing cursor page instead of silently duplicating data', async () => {
    const fetch = vi.fn(async () => page([bar(30)], 'available'))
    const { cache } = createCache(fetch)
    const target = query({ limit: 2, beforeTimestamp: 40 })

    await expect(cache.queryBars(target)).resolves.toBeDefined()
    await expect(cache.queryBars(target)).rejects.toThrow('did not advance cached coverage')
  })
})

describe('MarketDataCache window queries', () => {
  /** 2026-11 的第 n 天；窗口按 UTC 日期比较。 */
  const day = (n: number): number => Date.UTC(2026, 10, n)

  /** 按游标分页的取数替身：先给最新两天，再给更早两天，然后耗尽。 */
  function pagedFetch() {
    return vi.fn(async (beforeTimestamp?: number) => {
      if (beforeTimestamp === undefined) return page([bar(day(17)), bar(day(18))], 'available')
      if (beforeTimestamp === day(17)) return page([bar(day(15)), bar(day(16))], 'available')
      return page([])
    })
  }

  /** 窗口查询入参；用例只声明差异字段。 */
  function windowQuery(overrides: {
    limit?: number
    from?: string
    to?: string
  }): Parameters<MarketDataCache['queryBarsWindow']>[0] {
    return { ...query({ limit: overrides.limit ?? 10 }), ...overrides }
  }

  it('向前翻页直到覆盖 from，并裁剪到窗口内', async () => {
    const fetch = pagedFetch()
    const { cache } = createCache(fetch)

    const result = await cache.queryBarsWindow(
      windowQuery({ from: '2026-11-15', to: '2026-11-18' }),
    )

    expect(fetch).toHaveBeenCalledTimes(2)
    expect(result.series.data.map((item) => item.timestamp)).toEqual([
      day(15),
      day(16),
      day(17),
      day(18),
    ])
    expect(result.truncated).toBe(false)
  })

  it('limit 用尽仍未覆盖 from 时标记截断', async () => {
    const { cache } = createCache(pagedFetch())

    const result = await cache.queryBarsWindow(windowQuery({ from: '2026-11-01', limit: 2 }))

    expect(result.series.data.map((item) => item.timestamp)).toEqual([day(17), day(18)])
    expect(result.truncated).toBe(true)
  })

  it('历史耗尽不是截断', async () => {
    const { cache } = createCache(pagedFetch())

    const result = await cache.queryBarsWindow(windowQuery({ from: '2026-11-01' }))

    expect(result.series.data).toHaveLength(4)
    expect(result.truncated).toBe(false)
  })

  it('to 之前的数据才进入结果', async () => {
    const { cache } = createCache(pagedFetch())

    const result = await cache.queryBarsWindow(windowQuery({ to: '2026-11-17' }))

    expect(result.series.data.map((item) => item.timestamp)).toEqual([day(17)])
  })
})
