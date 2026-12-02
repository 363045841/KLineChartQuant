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

describe('createSymbolLogoDirectory', () => {
  it('coalesces concurrent lookups per market into one batch POST and persists hits/misses', async () => {
    const storage = createMemoryStorage()
    const fetchImpl = vi.fn<typeof fetch>(async (_input, init) => {
      // 保持 CORS 简单请求契约：禁止附加非白名单 Content-Type 头以免触发浏览器 OPTIONS 预检拦截。
      expect(init?.headers).toBeUndefined()
      expect(init?.credentials).toBe('omit')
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

    const directory = createSymbolLogoDirectory({ fetchImpl, storage })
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
    const hydrated = createSymbolLogoDirectory({ fetchImpl, storage })
    expect(hydrated.peek({ market: 'china', ticker: 'SSE:600519' })).toBe(
      'https://s3-symbol-logo.tradingview.com/moutai.svg',
    )
    expect(hydrated.peek({ market: 'china', ticker: 'SSE:999999' })).toBeNull()
    await hydrated.lookup({ market: 'china', ticker: 'SSE:999999' })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('does not negative-cache transient network failures so subsequent lookups can retry', async () => {
    let shouldFail = true
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      if (shouldFail) return new Response('bad gateway', { status: 502 })
      return new Response(JSON.stringify({ data: [{ s: 'NASDAQ:AAPL', d: ['apple'] }] }), {
        status: 200,
      })
    })

    const directory = createSymbolLogoDirectory({ fetchImpl })
    expect(await directory.lookup({ market: 'america', ticker: 'NASDAQ:AAPL' })).toBeNull()
    expect(directory.peek({ market: 'america', ticker: 'NASDAQ:AAPL' })).toBeUndefined()

    shouldFail = false
    expect(await directory.lookup({ market: 'america', ticker: 'NASDAQ:AAPL' })).toBe(
      'https://s3-symbol-logo.tradingview.com/apple.svg',
    )
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })
})
