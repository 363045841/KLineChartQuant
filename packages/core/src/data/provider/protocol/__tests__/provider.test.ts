/**
 * 验证协议 Provider 装配层：wire DTO 来自 Schema 生成模块，
 * Provider 只负责把协议 DTO 映射成领域模型，并把请求参数收敛为协议引用。
 */
import { describe, expect, it, vi } from 'vitest'
import { dataSourceRegistry } from '../../impl/sourceRegistry'
import type { InstrumentDescriptor, SourceCapabilities } from '../../types'
import { InstrumentType } from '../../types'
import { createHttpMarketDataTransport } from '../impl/httpTransport'
import { createMarketDataProvider } from '../impl/provider'
import type {
  MarketDataTransport,
  ProtocolBarSeries,
  ProtocolInstrumentDescriptor,
  ProtocolInstrumentSearchResult,
  ProtocolSourceProbe,
  ProtocolTimeShareRangeSeries,
  ProtocolTimeShareSeries,
} from '../types'

const marketModel: ProtocolSourceProbe['marketModels'][number] = {
  id: 'CN',
  timeZone: 'Asia/Shanghai',
  dayBoundary: { time: '00:00', zone: 'Asia/Shanghai' },
  sessions: [{ open: 570, close: 690 }, { open: 780, close: 900 }],
  slotMinutes: 1,
  defaultAggregation: 'original' as const,
  supportedAggregations: ['original' as const],
  pageLimit: 1000,
  tradingDays: [1, 2, 3, 4, 5],
}

const wireCapabilities: ProtocolInstrumentDescriptor['capabilities'] = {
  bars: { periods: ['D'], adjustments: ['none'] },
  tradingCalendar: true,
  timeShare: { maxTradingDays: 5 },
}

const instrument: InstrumentDescriptor = {
  id: 'gotdx:stock:1:600519',
  source: 'gotdx',
  symbol: '600519',
  name: '贵州茅台',
  instrumentType: 'stock',
  exchange: 'SH',
  marketModelId: 'CN',
  capabilities: {
    bars: { periods: ['D'], adjustments: ['none'] },
    tradingCalendar: true,
    timeShare: true,
    timeShareRange: { maxTradingDays: 5 },
  },
}

const wireInstrument: ProtocolInstrumentDescriptor = {
  id: 'gotdx:stock:1:600519',
  sourceId: 'gotdx',
  symbol: '600519',
  name: '贵州茅台',
  instrumentType: 'stock',
  exchange: 'SH',
  marketModelId: 'CN',
  capabilities: wireCapabilities,
}

const probeData: ProtocolSourceProbe = {
  protocolVersion: '2',
  status: 'online',
  checkedAt: 1,
  marketModels: [marketModel],
  capabilities: {
    instrumentTypes: ['stock'],
    aggregations: ['original'],
    capabilities: {
      bars: { periods: ['D'], adjustments: ['none'] },
      timeShare: { maxTradingDays: 5 },
    },
  },
}

/** 最小协议 Transport；各用例覆盖需要调用的方法。 */
function fakeTransport(overrides: Partial<MarketDataTransport> = {}): MarketDataTransport {
  return {
    probe: async () => probeData,
    searchInstruments: async (): Promise<ProtocolInstrumentSearchResult> => ({ items: [] }),
    fetchBars: async (): Promise<ProtocolBarSeries> => ({ items: [], olderData: 'unknown' }),
    fetchTimeShare: async (): Promise<ProtocolTimeShareSeries> => ({
      tradingDate: '2026-08-06',
      preClose: 1500,
      items: [],
    }),
    ...overrides,
  }
}

function respond(data: unknown): Response {
  return new Response(JSON.stringify({ data, requestId: 'r' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

function createProvider(transport: MarketDataTransport, capabilities?: SourceCapabilities) {
  return createMarketDataProvider({
    source: {
      id: 'gotdx',
      displayName: 'GOTDX',
      defaultBaseUrl: 'http://127.0.0.1:8080',
      ...(capabilities === undefined ? {} : { capabilities }),
    },
    transport,
  })
}

describe('createMarketDataProvider', () => {
  it('applies the declared source page limit on every request', async () => {
    const transport = fakeTransport()
    const fetchBars = vi.spyOn(transport, 'fetchBars')
    const provider = createProvider(transport, {
      instrumentTypes: ['stock'],
      bars: { periods: ['D'], adjustments: ['none'], maxBarsPerRequest: 798 },
    })
    await provider.bars!.fetch({
      instrument,
      period: 'D',
      adjustment: 'none',
      aggregation: 'original',
      limit: 3099,
    })
    expect(fetchBars).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 798 }), undefined)
  })

  it.each([
    { requested: 1, sourceLimit: 798, instrumentLimit: undefined, expected: 1 },
    { requested: 798, sourceLimit: 798, instrumentLimit: undefined, expected: 798 },
    { requested: 799, sourceLimit: 798, instrumentLimit: undefined, expected: 798 },
    { requested: 3099, sourceLimit: undefined, instrumentLimit: 500, expected: 500 },
    { requested: 3099, sourceLimit: 798, instrumentLimit: 200, expected: 200 },
    { requested: 3099, sourceLimit: undefined, instrumentLimit: undefined, expected: 3099 },
  ])(
    'requests $expected bars for $requested with source $sourceLimit / instrument $instrumentLimit',
    async ({ requested, sourceLimit, instrumentLimit, expected }) => {
      const transport = fakeTransport()
      const fetchBars = vi.spyOn(transport, 'fetchBars')
      const provider = createProvider(
        transport,
        sourceLimit === undefined
          ? undefined
          : {
              instrumentTypes: ['stock'],
              bars: { periods: ['D'], adjustments: ['none'], maxBarsPerRequest: sourceLimit },
            },
      )
      const signal = new AbortController().signal
      const beforeTimestamp = 1709794800000
      await provider.bars!.fetch({
        instrument: {
          ...instrument,
          capabilities: {
            ...instrument.capabilities,
            bars: { periods: ['D'], adjustments: ['none'], maxBarsPerRequest: instrumentLimit },
          },
        },
        period: 'D',
        adjustment: 'none',
        aggregation: 'original',
        limit: requested,
        beforeTimestamp,
        signal,
      })
      expect(fetchBars).toHaveBeenCalledWith(
        expect.objectContaining({ limit: expected, beforeTimestamp }),
        signal,
      )
    },
  )

  it('reports probe online with local latency', async () => {
    const provider = createProvider(fakeTransport())
    await expect(provider.probe()).resolves.toMatchObject({
      status: 'online',
      checkedAt: 1,
      latencyMs: expect.any(Number),
    })
  })

  it('falls back to offline when the transport probe throws', async () => {
    const provider = createProvider(
      fakeTransport({
        probe: async () => {
          throw new Error('connection refused')
        },
      }),
    )
    await expect(provider.probe()).resolves.toMatchObject({
      status: 'offline',
      message: 'connection refused',
    })
  })

  it('reports the connector declaration without overwriting the registered one', async () => {
    const declared: SourceCapabilities = {
      instrumentTypes: ['stock'],
      bars: { periods: ['D'], adjustments: ['none'] },
    }
    const reported: ProtocolSourceProbe['capabilities'] = {
      instrumentTypes: ['crypto'],
      aggregations: ['original'],
      capabilities: { bars: { periods: ['1'], adjustments: ['none'] } },
    }
    const provider = createProvider(
      createHttpMarketDataTransport({
        baseUrl: 'http://127.0.0.1:8090',
        fetchImpl: async () =>
          respond({ protocolVersion: '2', status: 'online', checkedAt: 1, marketModels: [marketModel], capabilities: reported }),
      }),
      declared,
    )
    await expect(provider.probe()).resolves.toMatchObject({
      status: 'online',
      checkedAt: 1,
      observedCapabilities: {
        instrumentTypes: ['crypto'],
        bars: { periods: ['1'], adjustments: ['none'] },
        aggregations: ['original'],
      },
    })
    expect(provider.source.capabilities).toBe(declared)
  })

  it('drops a connector declaration that does not match the protocol', async () => {
    const provider = createProvider(
      createHttpMarketDataTransport({
        baseUrl: 'http://127.0.0.1:8090',
        fetchImpl: async () =>
          respond({
            protocolVersion: '2',
            status: 'online',
            checkedAt: 1,
            marketModels: [marketModel],
            capabilities: { assetClasses: ['crypto'] },
          }),
      }),
    )
    await expect(provider.probe()).resolves.not.toHaveProperty('observedCapabilities')
  })

  it('serves the trading calendar when the instrument declares it', async () => {
    const fetchTradingCalendar = vi.fn(async () => ({ futureTimestamps: [2] }))
    const provider = createProvider(fakeTransport({ fetchTradingCalendar }))
    await expect(
      provider.tradingCalendar!.fetch({
        instrument,
        period: 'D',
        adjustment: 'none',
        aggregation: 'original',
        anchorTimestamp: 1,
        count: 1,
      }),
    ).resolves.toEqual({ anchorTimestamp: 1, futureTimestamps: [2] })
    expect(fetchTradingCalendar).toHaveBeenCalledWith(
      expect.objectContaining({
        instrumentId: instrument.id,
        anchorTimestamp: 1,
        count: 1,
      }),
      undefined,
    )
  })

  it('maps catalog items and filters by instrument type', async () => {
    const provider = createProvider(
      fakeTransport({
        searchInstruments: async () => ({ items: [wireInstrument] }),
      }),
    )
    await expect(provider.catalog!.search({ keyword: '茅台', limit: 10 })).resolves.toEqual([
      instrument,
    ])
    await expect(
      provider.catalog!.search({
        keyword: '茅台',
        limit: 10,
        instrumentTypes: [InstrumentType.Index],
      }),
    ).resolves.toEqual([])
    await expect(
      provider.catalog!.search({ keyword: '茅台', limit: 10, instrumentTypes: ['unknown'] }),
    ).resolves.toEqual([instrument])
  })

  it('maps a wire unknown instrument type explicitly', async () => {
    const provider = createProvider(
      fakeTransport({
        searchInstruments: async () => ({
          items: [{ ...wireInstrument, instrumentType: 'unknown' }],
        }),
      }),
    )
    await expect(provider.catalog!.search({ keyword: '茅台', limit: 10 })).resolves.toEqual([
      { ...instrument, instrumentType: 'unknown' },
    ])
  })

  it('rejects catalog responses whose capabilities violate the schema', async () => {
    const provider = createProvider(
      createHttpMarketDataTransport({
        baseUrl: 'http://127.0.0.1:8090',
        fetchImpl: async () =>
          respond({
            items: [
              {
                ...wireInstrument,
                capabilities: { bars: { adjustments: ['none'] }, tradingCalendar: true, timeShare: true },
              },
            ],
          }),
      }),
    )
    await expect(provider.catalog!.search({ keyword: '600519', limit: 10 })).rejects.toThrow(
      /invalid v2 response data/,
    )
  })

  it('maps bars and falls back to lot for CN non-index instruments', async () => {
    const provider = createProvider(
      fakeTransport({
        fetchBars: async () => ({
          olderData: 'unknown',
          items: [
            {
              timestamp: 1,
              open: 1,
              high: 2,
              low: 0.5,
              close: 1.5,
              volume: 100,
              changePercent: 1.5,
            },
          ],
        }),
      }),
    )
    const series = await provider.bars!.fetch({
      instrument,
      period: 'D',
      adjustment: 'none',
      aggregation: 'original',
      limit: 500,
    })
    expect(series.timezone).toBe('Asia/Shanghai')
    expect(series.volumeUnit).toBe('lot')
    expect(series.olderData).toBe('unknown')
    expect(series.data).toEqual([
      expect.objectContaining({ close: 1.5, volume: 100, changePercent: 1.5 }),
    ])
  })

  it('uses the instrument volumeUnit declaration', async () => {
    const provider = createProvider(fakeTransport())
    const series = await provider.bars!.fetch({
      instrument: { ...instrument, volumeUnit: 'share' },
      period: 'D',
      adjustment: 'none',
      aggregation: 'original',
      limit: 500,
    })
    expect(series.volumeUnit).toBe('share')
  })

  it('rejects bars when the instrument lacks the capability', async () => {
    const noBars: InstrumentDescriptor = {
      ...instrument,
      capabilities: { ...instrument.capabilities, bars: undefined },
    }
    const provider = createProvider(fakeTransport())
    await expect(
      provider.bars!.fetch({
        instrument: noBars,
        period: 'D',
        adjustment: 'none',
        aggregation: 'original',
        limit: 500,
      }),
    ).rejects.toThrow(/does not support bars/)
  })

  it('rejects timeShare when the instrument has no session', async () => {
    const noSession: InstrumentDescriptor = { ...instrument, marketModelId: undefined }
    const provider = createProvider(fakeTransport())
    await expect(
      provider.timeShare!.fetch({ instrument: noSession, tradingDate: '2026-08-06' }),
    ).rejects.toThrow(/marketModelId is required/)
  })

  it('maps timeshare with preClose and amount', async () => {
    const provider = createProvider(
      fakeTransport({
        fetchTimeShare: async () => ({
          tradingDate: '2026-08-06',
          preClose: 1500,
          items: [{ timestamp: 1, price: 1501, average: 1500.5, amount: 100 }],
        }),
      }),
    )
    const series = await provider.timeShare!.fetch({ instrument, tradingDate: '2026-08-06' })
    expect(series).toMatchObject({
      instrumentId: instrument.id,
      tradingDate: '2026-08-06',
      timezone: 'Asia/Shanghai',
      preClose: 1500,
      data: [expect.objectContaining({ amount: 100 })],
    })
  })

  it('maps a multi-day timeshare range when the instrument supports it', async () => {
    const rangeInstrument: InstrumentDescriptor = {
      ...instrument,
      capabilities: { ...instrument.capabilities, timeShareRange: { maxTradingDays: 5 } },
    }
    const provider = createProvider(
      fakeTransport({
        fetchTimeShareRange: async (): Promise<ProtocolTimeShareRangeSeries> => ({
          olderData: 'unknown',
          days: [
            {
              tradingDate: '2026-08-05',
              preClose: 1500,
              items: [{ timestamp: 1, price: 1501, average: 1500.5 }],
            },
          ],
        }),
      }),
    )

    const range = await provider.timeShareRange!.fetch({
      instrument: rangeInstrument,
      endTradingDate: '2026-08-05',
      days: 5,
    })

    expect(range).toMatchObject({
      instrumentId: rangeInstrument.id,
      requestedDays: 5,
      days: [
        expect.objectContaining({
          tradingDate: '2026-08-05',
          data: [expect.objectContaining({ price: 1501 })],
        }),
      ],
    })
  })

  it('resolves the session timezone of every binance market', async () => {
    const provider = createMarketDataProvider({
      source: { ...dataSourceRegistry.binance },
      transport: fakeTransport({
        fetchBars: async () => ({ olderData: 'unknown', items: [] }),
      }),
    })
    for (const [id, marketModelId] of [
      ['binance:spot:BTCUSDT', 'BINANCE_SPOT'],
      ['binance:perp:BTCUSDT', 'BINANCE_PERP'],
      ['binance:perp:ANTUSDT', 'BINANCE_PERP'],
    ] as const) {
      const series = await provider.bars!.fetch({
        instrument: {
          ...instrument,
          id,
          source: 'binance',
          marketModelId,
          exchange: 'BINANCE',
          capabilities: { bars: { periods: ['D'], adjustments: ['none'] } },
        },
        period: 'D',
        adjustment: 'none',
        aggregation: 'original',
        limit: 10,
      })
      expect(series.timezone).toBe('UTC')
    }
  })
})
