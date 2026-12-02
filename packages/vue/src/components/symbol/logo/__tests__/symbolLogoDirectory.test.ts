/** 验证市场矢量目录的同微任务批量合并、负缓存与存储恢复。 */
import { describe, expect, it, vi } from 'vitest'
import { createSymbolLogoDirectory, type SymbolLogoStorage } from '../impl/symbolLogoDirectory.js'

function createMemoryStorage(): SymbolLogoStorage {
  const store = new Map<string, string>()
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value)
    },
  }
}

const SCANNER_BASE = 'https://connector.test/api/v1/market-data/symbol-logos'
const resolveScannerBase = (): string => SCANNER_BASE

describe('createSymbolLogoDirectory', () => {
  it('coalesces concurrent lookups per market into one batch POST and persists hits/misses', async () => {
    const storage = createMemoryStorage()
    const fetchImpl = vi.fn<typeof fetch>(async (input, init) => {
      expect(input).toBe(`${SCANNER_BASE}/china`)
      const bodyText = typeof init?.body === 'string' ? init.body : '{}'
      const parsed: unknown = JSON.parse(bodyText)
      expect(parsed).toEqual({
        symbols: { tickers: ['SSE:600519', 'SZSE:300750', 'SSE:999999'] },
        columns: ['logoid'],
      })
      return new Response(
        JSON.stringify({
          data: [
            { s: 'SSE:600519', d: ['moutai'] },
            { s: 'SZSE:300750', d: ['contemporary-amper'] },
            { s: 'SSE:999999', d: [null] },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      )
    })

    const directory = createSymbolLogoDirectory({ fetchImpl, storage, resolveScannerBase })
    const [moutai, catl, dupMoutai, unknown] = await Promise.all([
      directory.lookup({ market: 'china', ticker: 'SSE:600519' }),
      directory.lookup({ market: 'china', ticker: 'SZSE:300750' }),
      directory.lookup({ market: 'china', ticker: 'sse:600519' }),
      directory.lookup({ market: 'china', ticker: 'SSE:999999' }),
    ])

    expect(fetchImpl).toHaveBeenCalledTimes(1)
    expect(moutai).toBe('https://s3-symbol-logo.tradingview.com/moutai.svg')
    expect(dupMoutai).toBe('https://s3-symbol-logo.tradingview.com/moutai.svg')
    expect(catl).toBe('https://s3-symbol-logo.tradingview.com/contemporary-amper.svg')
    expect(unknown).toBeNull()

    // 重新实例化的目录直接命中持久层缓存（含负缓存），不再发网络请求。
    const hydrated = createSymbolLogoDirectory({ fetchImpl, storage, resolveScannerBase })
    expect(hydrated.peek({ market: 'china', ticker: 'SSE:600519' })).toBe(
      'https://s3-symbol-logo.tradingview.com/moutai.svg',
    )
    expect(hydrated.peek({ market: 'china', ticker: 'SSE:999999' })).toBeNull()
    await hydrated.lookup({ market: 'china', ticker: 'SSE:999999' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('does not negative-cache transient network failures so subsequent lookups can retry', async () => {
    let shouldFail = true
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      expect(input).toBe(`${SCANNER_BASE}/america`)
      if (shouldFail) return new Response('bad gateway', { status: 502 })
      return new Response(JSON.stringify({ data: [{ s: 'NASDAQ:AAPL', d: ['apple'] }] }), {
        status: 200,
      })
    })

    const directory = createSymbolLogoDirectory({ fetchImpl, resolveScannerBase })
    expect(await directory.lookup({ market: 'america', ticker: 'NASDAQ:AAPL' })).toBeNull()
    expect(directory.peek({ market: 'america', ticker: 'NASDAQ:AAPL' })).toBeUndefined()

    shouldFail = false
    expect(await directory.lookup({ market: 'america', ticker: 'NASDAQ:AAPL' })).toBe(
      'https://s3-symbol-logo.tradingview.com/apple.svg',
    )
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('normalizes the proxy base and appends the market', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () =>
      new Response('{"data":[]}', { status: 200 }),
    )
    const directory = createSymbolLogoDirectory({
      fetchImpl,
      resolveScannerBase: () => `${SCANNER_BASE}/`,
    })
    expect(await directory.lookup({ market: 'hongkong', ticker: 'HKEX:700' })).toBeNull()
    expect(fetchImpl).toHaveBeenCalledWith(`${SCANNER_BASE}/hongkong`, expect.anything())
  })
})
