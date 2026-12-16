/** 期权适配器：映射、端点查询、失败/过期语义与请求合并。 */
import type { MarketDataSource, OptionDataSource } from '@363045841yyt/klinechart-core/market-data'
import type {
  OptionChainData,
  OptionIvHistoryData,
  OptionMetricsData,
} from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it, vi } from 'vitest'
import { createOptionDataSource } from '../createOptionDataSource.js'

const METRICS: OptionMetricsData = {
  underlying: 'BTC',
  resolution: 'minute',
  rows: [],
  truncated: false,
  status: 'ok',
}

const IV_HISTORY: OptionIvHistoryData = {
  underlying: 'BTC',
  rows: [],
  truncated: false,
  status: 'ok',
}

const CHAIN: OptionChainData = {
  underlying: 'BTC',
  capturedAt: 1,
  venue: 'deribit',
  underlyingPrice: 100,
  contracts: [],
  truncated: false,
  status: 'ok',
}

function envelope(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ requestId: 'test', data }), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

function optionOf(source: MarketDataSource): OptionDataSource {
  if (source.option === undefined) throw new Error('source has no option capability')
  return source.option
}

const baseOptions = {
  baseUrl: 'http://collector.test',
  fetch: async () => envelope(METRICS),
}

describe('createOptionDataSource', () => {
  it.each([
    ['BTCUSDT', 'BTC'],
    ['BTCUSDT.P', 'BTC'],
    [' btcusdt.p ', 'BTC'],
    ['ETHUSDT', 'ETH'],
    ['SOLUSDT.P', 'SOL'],
    ['BNBUSDT', 'BNB'],
    ['XRPUSDT', 'XRP'],
    ['AAPL', null],
    ['BTCUSD', null],
    ['', null],
  ])('resolveUnderlying(%j) → %j', (symbol, expected) => {
    const source = createOptionDataSource(baseOptions)
    expect(optionOf(source).resolveUnderlying(symbol)).toBe(expected)
  })

  it('声明纯期权能力，不提供 bars / instruments', () => {
    const source = createOptionDataSource(baseOptions)
    expect(source.capabilities.option?.surfaces).toEqual(['chain', 'metrics', 'ivHistory'])
    expect(source.bars).toBeUndefined()
    expect(source.instruments).toBeUndefined()
  })

  it.each([
    {
      name: 'metrics',
      path: '/options/metrics?underlying=BTC&resolution=hour&days=30&limit=500',
      data: METRICS,
      run: (option: OptionDataSource) =>
        option.readMetrics({ underlying: 'BTC', resolution: 'hour', days: 30, limit: 500 }),
    },
    {
      name: 'iv-history',
      path: '/options/iv-history?underlying=ETH&days=400',
      data: IV_HISTORY,
      run: (option: OptionDataSource) =>
        option.readIvHistory({ underlying: 'ETH', days: 400 }),
    },
    {
      name: 'chain',
      path: '/options/chain?underlying=BTC&expiry=2026-12-25&strikeMin=100&strikeMax=200&limit=2',
      data: CHAIN,
      run: (option: OptionDataSource) =>
        option.readChain({
          underlying: 'BTC',
          expiry: '2026-12-25',
          strikeMin: 100,
          strikeMax: 200,
          limit: 2,
        }),
    },
  ])('$name 返回 V2 data 并携带查询参数', async ({ path, data, run }) => {
    const request = vi.fn(async (input: RequestInfo | URL) => {
      expect(String(input)).toBe(`http://collector.test${path}`)
      return envelope(data)
    })
    const source = createOptionDataSource({ ...baseOptions, fetch: request })
    await expect(run(optionOf(source))).resolves.toEqual(data)
    expect(request).toHaveBeenCalledOnce()
  })

  it('传输失败降级为 unavailable，并上报诊断', async () => {
    const onError = vi.fn()
    const source = createOptionDataSource({
      ...baseOptions,
      fetch: async () => envelope({ error: 'boom' }, 500),
      onError,
    })
    const option = optionOf(source)
    await expect(option.readMetrics({ underlying: 'BTC' })).resolves.toMatchObject({
      status: 'unavailable',
      rows: [],
    })
    await expect(option.readIvHistory({ underlying: 'BTC' })).resolves.toMatchObject({
      status: 'unavailable',
      rows: [],
    })
    await expect(option.readChain({ underlying: 'BTC' })).resolves.toMatchObject({
      status: 'unavailable',
      capturedAt: null,
      venue: null,
      contracts: [],
    })
    expect(onError).toHaveBeenCalledTimes(3)
  })

  it('过期后重拉失败返回 stale 缓存', async () => {
    let now = 0
    let fail = false
    const source = createOptionDataSource({
      ...baseOptions,
      now: () => now,
      cacheTtlMs: 1000,
      fetch: async () => (fail ? envelope({}, 500) : envelope(METRICS)),
    })
    const option = optionOf(source)
    await expect(option.readMetrics({ underlying: 'BTC' })).resolves.toMatchObject({ status: 'ok' })
    now = 2000
    fail = true
    await expect(option.readMetrics({ underlying: 'BTC' })).resolves.toMatchObject({
      status: 'stale',
      underlying: 'BTC',
    })
  })

  it('同 URL 并发只发一次请求；单方取消不中止共享请求', async () => {
    let resolveFetch: ((response: Response) => void) | undefined
    let sharedSignal: AbortSignal | undefined
    const fetchImpl = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
      sharedSignal = init?.signal ?? undefined
      return new Promise<Response>((resolve) => {
        resolveFetch = resolve
      })
    })
    const source = createOptionDataSource({ ...baseOptions, fetch: fetchImpl })
    const option = optionOf(source)
    const first = new AbortController()
    const second = new AbortController()
    const a = option.readMetrics({ underlying: 'BTC' }, first.signal)
    const b = option.readMetrics({ underlying: 'BTC' }, second.signal)
    await Promise.resolve()
    expect(fetchImpl).toHaveBeenCalledOnce()
    first.abort()
    await expect(a).rejects.toMatchObject({ name: 'AbortError' })
    expect(sharedSignal?.aborted).toBe(false)
    resolveFetch?.(envelope(METRICS))
    await expect(b).resolves.toEqual(METRICS)
  })
})
