/**
 * 跨市场筛选器与板块市值热力图契约测试：验证多因子过滤、排序、标准 marketModelId 路由、
 * HTTP 批量扫描水合以及离线优雅降级。
 */
import { describe, expect, it, vi } from 'vitest'
import { createInMemoryScreenerSource, createScannerHttpScreenerSource } from '../index'

describe('market screener & heatmap contract', () => {
  it('内存源支持三市场资产池、多因子过滤、排序及标准 marketModelId 路由描述', async () => {
    const source = createInMemoryScreenerSource()
    const cnAll = await source.query({ pool: 'cn', sortBy: 'changePct', sortAsc: false })
    expect(cnAll.rows.length).toBeGreaterThan(10)
    expect(cnAll.rows[0]!.changePct).toBeGreaterThanOrEqual(cnAll.rows[1]!.changePct)
    expect(cnAll.rows[0]!.instrument.marketModelId).toBe('CN')

    const cryptoOversold = await source.query({ pool: 'crypto', preset: 'oversold' })
    expect(cryptoOversold.rows.length).toBeGreaterThan(0)
    for (const row of cryptoOversold.rows) {
      expect(row.rsi14).toBeLessThanOrEqual(40)
      expect(row.instrument.marketModelId).toBe('BINANCE_SPOT')
    }

    const usTree = await source.heatmap({ pool: 'us', keyword: 'NVDA' })
    expect(usTree.children).toHaveLength(1)
    expect(usTree.children[0]!.children[0]!.row.instrument.marketModelId).toBe('US')
  })

  it('HTTP 批量扫描源在在线时原子水合实时指标，在网络失败时优雅降级不抛错', async () => {
    const okFetch = vi.fn<typeof fetch>(
      async () =>
        new Response(
          JSON.stringify({
            data: [{ s: 'NASDAQ:NVDA', d: [152.5, 4.2, 520e8, 66.4, 144.0, 1.62] }],
          }),
          { status: 200 },
        ),
    )
    const httpSource = createScannerHttpScreenerSource({ fetchImpl: okFetch })
    const usPage = await httpSource.query({ pool: 'us', keyword: 'NVDA' })
    expect(usPage.liveHydrated).toBe(true)
    expect(usPage.rows[0]!.price).toBe(152.5)
    expect(usPage.rows[0]!.changePct).toBe(4.2)
    expect(okFetch).toHaveBeenCalledTimes(1)

    // TTL 内再次查询复用缓存，不重复发起网络请求
    await httpSource.query({ pool: 'us' })
    expect(okFetch).toHaveBeenCalledTimes(1)

    // 网络异常时静默降级至内置基准快照
    const failSource = createScannerHttpScreenerSource({
      fetchImpl: async () => {
        throw new Error('offline')
      },
    })
    const fallbackPage = await failSource.query({ pool: 'cn', limit: 5 })
    expect(fallbackPage.liveHydrated).toBe(false)
    expect(fallbackPage.rows).toHaveLength(5)
  })
})
