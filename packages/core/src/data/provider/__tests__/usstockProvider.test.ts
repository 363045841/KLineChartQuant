/** 美股聚合数据源的内置注册声明与线协议入口测试。 */
import { DataSource } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it, vi } from 'vitest'
import { unavailableEventStream } from '../../stream/__tests__/helpers/eventStreamKit'
import { installBuiltinProviders } from '../impl/sources/index'
import { MarketDataProviderRegistry } from '../registry'

describe('usstock 数据源注册', () => {
  it('在共享注册表声明实时 K 线能力、默认端口与口径说明', async () => {
    const registry = new MarketDataProviderRegistry()
    const fetchMock = vi.fn<typeof fetch>(async () =>
      new Response(JSON.stringify({ data: { status: 'online', checkedAt: 1 }, requestId: 'r1' }), { status: 200 }),
    )
    installBuiltinProviders(registry, { fetchImpl: fetchMock, openEventStream: unavailableEventStream })
    const provider = registry.getRequired(DataSource.usstock)
    expect(provider.source.id).toBe('usstock')
    expect(Object.keys(provider.streams ?? {})).toEqual(['bars', 'quotes'])
    expect(provider.source.defaultBaseUrl).toBe('http://127.0.0.1:8096')
    expect(provider.source.description).toContain('日内分钟由 Finnhub 逐笔成交本地聚合')
    expect(provider.source.description).toContain('日/周/月线历史来自 Massive 日线')
    expect(provider.source.description).toContain('非交易所官方 K 线')
    await provider.probe()
    expect(fetchMock.mock.calls[0]?.[0]).toBe('http://127.0.0.1:8096/api/v2/market-data/sources/usstock/probe')
  })
})
