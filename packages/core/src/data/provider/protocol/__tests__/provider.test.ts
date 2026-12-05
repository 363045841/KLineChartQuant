// 验证 Provider 装配器的领域映射、能力断言、时区解析与 probe 容错
import { describe, expect, it, vi } from 'vitest'
import { dataSourceRegistry } from '../../impl/sourceRegistry'
import type { InstrumentDescriptor, SourceCapabilities } from '../../types'
import { InstrumentType } from '../../types'
import { createHttpMarketDataTransport } from '../impl/httpTransport'
import { createMarketDataProvider } from '../impl/provider'
import type {
  MarketDataTransport,
  ProtocolBarSeries,
  ProtocolInstrumentSearchResult,
  ProtocolTimeShareSeries,
} from '../types'

const instrument: InstrumentDescriptor = {
  id: 'gotdx:stock:1:600519',
  source: 'gotdx',
  symbol: '600519',
  name: '贵州茅台',
  instrumentType: 'stock',
  exchange: 'SH',
  sessionId: 'CN',
  providerRef: { market: 1, kind: 'stock' },
  capabilities: {
    bars: { periods: ['D'], adjustments: ['none'] },
    timeShare: true,
  },
}

/** 后端 wire 条目字段名固定为 sourceId；领域模型统一叫 source。 */
const wireInstrument = { ...instrument, sourceId: instrument.source }

// 构造只探针的假 Transport，其余能力由各测试按需覆盖
function fakeTransport(overrides: Partial<MarketDataTransport> = {}): MarketDataTransport {
  return {
    probe: async () => ({ status: 'online', checkedAt: 1 }),
    searchInstruments: async (): Promise<ProtocolInstrumentSearchResult> => ({ items: [] }),
    fetchBars: async (): Promise<ProtocolBarSeries> => ({
      instrumentId: 'gotdx:stock:1:600519',
      period: 'D',
      adjustment: 'none',
      barAggregation: 'original',
      timezone: 'Asia/Shanghai',
      items: [],
      olderData: 'unknown',
    }),
    fetchTimeShare: async (): Promise<ProtocolTimeShareSeries> => ({
      instrumentId: 'gotdx:stock:1:600519',
      tradingDate: '2026-08-06',
      timezone: 'Asia/Shanghai',
      preClose: 1500,
      items: [],
    }),
    ...overrides,
  }
}

// 回放网络形状：畸形数据只能经由 wire 进入，避免在测试里构造类型断言
function respond(data: unknown): Response {
  return new Response(JSON.stringify({ data, requestId: 'r' }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })
}

// 以 GOTDX 元信息构造装配器，便于断言错误消息前缀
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
  // 源级单页上限来自静态声明：每次请求都按当前声明收紧，不依赖探测结果。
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
      barAggregation: 'original',
      limit: 3099,
    })
    expect(fetchBars).toHaveBeenLastCalledWith(expect.objectContaining({ limit: 798 }), undefined)
  })

  // 大视口、缩放与旧布局均须遵守当前源声明的单页上限，不限制整批历史目标。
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
        barAggregation: 'original',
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

  // 验证探测成功时透传状态并附带耗时
  it('reports probe online with latency', async () => {
    const provider = createProvider(fakeTransport())
    await expect(provider.probe()).resolves.toMatchObject({
      status: 'online',
      checkedAt: 1,
      latencyMs: expect.any(Number),
    })
  })

  // 验证 Transport 抛错时探测回退为 offline 并保留错误消息，而非向上抛出
  // 探测响应根部的缺省聚合口径要并入能力声明：它是经纪商数据缺陷修正的唯一出口
  it.each([
    ['europe-traditional', 'europe-traditional'],
    ['未知取值', undefined],
  ])('folds probe-level default aggregation %s into capabilities', async (declared, expected) => {
    const transport = createHttpMarketDataTransport({
      baseUrl: 'http://127.0.0.1:8080',
      fetchImpl: async () =>
        respond({
          status: 'online',
          checkedAt: 1,
          defaultBarAggregation: declared,
          capabilities: {
            instrumentTypes: ['forex'],
            bars: { periods: ['240'], adjustments: ['none'] },
          },
        }),
    })
    const result = await createProvider(transport).probe()
    expect(result.capabilities?.bars?.defaultBarAggregation).toBe(expected)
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

  // 探测返回 Connector 的声明，但不覆盖注册时的声明。
  it('reports the connector declaration without overwriting the registered one', async () => {
    const declared = {
      instrumentTypes: ['stock' as const],
      bars: { periods: ['D' as const], adjustments: ['none' as const] },
    }
    const reported = {
      instrumentTypes: ['crypto' as const],
      bars: { periods: ['1' as const], adjustments: ['none' as const] },
    }
    const provider = createProvider(
      createHttpMarketDataTransport({
        baseUrl: 'http://127.0.0.1:8090',
        fetchImpl: async () => respond({ status: 'online', checkedAt: 1, capabilities: reported }),
      }),
      declared,
    )
    await expect(provider.probe()).resolves.toMatchObject({
      status: 'online',
      checkedAt: 1,
      capabilities: reported,
    })
    expect(provider.source.capabilities).toBe(declared)
  })

  // 形状不合协议的声明不能进入观测，避免 UI 读到半份契约。
  it('drops a connector declaration that does not match the protocol', async () => {
    const provider = createProvider(
      createHttpMarketDataTransport({
        baseUrl: 'http://127.0.0.1:8090',
        fetchImpl: async () =>
          respond({ status: 'online', checkedAt: 1, capabilities: { assetClasses: ['crypto'] } }),
      }),
    )
    await expect(provider.probe()).resolves.not.toHaveProperty('capabilities')
  })

  // 交易日历是品种能力：品种声明了就能用，不再要求源级声明。
  it('serves the trading calendar when the instrument declares it', async () => {
    const fetchTradingCalendar = vi.fn(async () => ({
      anchorTimestamp: 1,
      futureTimestamps: [2],
    }))
    const provider = createProvider(fakeTransport({ fetchTradingCalendar }))
    await provider.tradingCalendar!.fetch({
      instrument: {
        ...instrument,
        capabilities: { ...instrument.capabilities, tradingCalendar: true },
      },
      period: 'D',
      adjustment: 'none',
      barAggregation: 'original',
      anchorTimestamp: 1,
      count: 1,
    })
    expect(fetchTradingCalendar).toHaveBeenCalledOnce()
  })

  // 验证品种目录映射到领域模型，并按要求过滤 instrumentTypes
  it('maps catalog items and filters by instrument type', async () => {
    const provider = createProvider(
      fakeTransport({
        searchInstruments: async () => ({
          items: [wireInstrument],
        }),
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
    // unknown 不参与筛选：带 unknown 的请求按无条件处理，返回全部品种。
    await expect(
      provider.catalog!.search({ keyword: '茅台', limit: 10, instrumentTypes: ['unknown'] }),
    ).resolves.toEqual([instrument])
  })

  // 旧连接器不报 instrumentType：归为 unknown，不能让规格在持久化边界上失效
  it('normalizes a missing instrumentType to unknown', async () => {
    const provider = createProvider(
      fakeTransport({
        searchInstruments: async () => ({
          items: [{ ...wireInstrument, instrumentType: undefined }],
        }),
      }),
    )
    await expect(provider.catalog!.search({ keyword: '茅台', limit: 10 })).resolves.toEqual([
      { ...instrument, instrumentType: 'unknown' },
    ])
  })

  // 目录里单个品种的能力声明不合协议时只丢弃该品种，其余品种仍可用于路由
  it('drops catalog items whose capabilities are unusable', async () => {
    const provider = createProvider(
      createHttpMarketDataTransport({
        baseUrl: 'http://127.0.0.1:8090',
        fetchImpl: async () =>
          respond({
            items: [
              { ...wireInstrument, capabilities: { bars: { adjustments: ['none'] } } },
              wireInstrument,
            ],
          }),
      }),
    )
    await expect(provider.catalog!.search({ keyword: '600519', limit: 10 })).resolves.toEqual([
      instrument,
    ])
  })

  // 验证 K 线请求完成字段映射，并兜底推断 CN 非指数品种的成交量单位
  it('maps bars and falls back to lot for CN non-index instruments', async () => {
    const provider = createProvider(
      fakeTransport({
        fetchBars: async () => ({
          instrumentId: 'gotdx:stock:1:600519',
          period: 'D',
          adjustment: 'none',
          barAggregation: 'original',
          timezone: 'Asia/Shanghai',
          olderData: 'unknown',
          items: [{ timestamp: 1, open: 1, high: 2, low: 0.5, close: 1.5, volume: 100 }],
        }),
      }),
    )
    const series = await provider.bars!.fetch({
      instrument,
      period: 'D',
      adjustment: 'none',
      barAggregation: 'original',
      limit: 500,
    })
    expect(series.timezone).toBe('Asia/Shanghai')
    expect(series.volumeUnit).toBe('lot')
    expect(series.olderData).toBe('unknown')
    expect(series.data).toEqual([expect.objectContaining({ close: 1.5, volume: 100 })])
  })

  // 验证 K 线请求透传自定义成交量单位规则（后端返回优先）
  it('prefers the transport volumeUnit over the local fallback', async () => {
    const provider = createProvider(
      fakeTransport({
        fetchBars: async () => ({
          instrumentId: 'gotdx:stock:1:600519',
          period: 'D',
          adjustment: 'none',
          barAggregation: 'original',
          timezone: 'Asia/Shanghai',
          volumeUnit: 'share',
          olderData: 'exhausted',
          items: [],
        }),
      }),
    )
    const series = await provider.bars!.fetch({
      instrument,
      period: 'D',
      adjustment: 'none',
      barAggregation: 'original',
      limit: 500,
    })
    expect(series.volumeUnit).toBe('share')
  })

  // 验证品种未声明 bars 能力时拒绝请求
  it('rejects bars when the instrument lacks the capability', async () => {
    const noBars = { ...instrument, capabilities: { timeShare: true } }
    const provider = createProvider(fakeTransport())
    await expect(
      provider.bars!.fetch({
        instrument: noBars,
        period: 'D',
        adjustment: 'none',
        barAggregation: 'original',
        limit: 500,
      }),
    ).rejects.toThrow(/does not support bars/)
  })

  // 验证品种缺少会话标识时拒绝分时请求并给出诊断信息
  it('rejects timeShare when the instrument has no session', async () => {
    const noSession = { ...instrument, sessionId: undefined }
    const provider = createProvider(fakeTransport())
    await expect(
      provider.timeShare!.fetch({ instrument: noSession, tradingDate: '2026-08-06' }),
    ).rejects.toThrow(/sessionId is required/)
  })

  // 验证分时请求保留昨收与成交额字段并透传时区
  it('maps timeshare with preClose and amount', async () => {
    const provider = createProvider(
      fakeTransport({
        fetchTimeShare: async () => ({
          instrumentId: 'gotdx:stock:1:600519',
          tradingDate: '2026-08-06',
          timezone: 'Asia/Shanghai',
          preClose: 1500,
          items: [{ timestamp: 1, price: 1501, average: 1500.5, amount: 100 }],
        }),
      }),
    )
    const series = await provider.timeShare!.fetch({ instrument, tradingDate: '2026-08-06' })
    expect(series).toMatchObject({
      preClose: 1500,
      timezone: 'Asia/Shanghai',
      data: [expect.objectContaining({ amount: 100 })],
    })
  })

  it('maps a multi-day timeshare range when the instrument supports it', async () => {
    const rangeInstrument = {
      ...instrument,
      capabilities: { ...instrument.capabilities, timeShareRange: { maxTradingDays: 5 } },
    }
    const provider = createProvider(
      fakeTransport({
        fetchTimeShareRange: async () => ({
          instrumentId: rangeInstrument.id,
          timezone: 'Asia/Shanghai',
          requestedDays: 5,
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
      requestedDays: 5,
      days: [
        expect.objectContaining({
          tradingDate: '2026-08-05',
          data: [expect.objectContaining({ price: 1501 })],
        }),
      ],
    })
  })

  // 内置 Binance 注册必须覆盖 connector 下发的两个市场会话，否则永续取时区时直接抛错。
  // TradFi 永续（如 Pre-IPO 的 ANTUSDT）复用 BINANCE_PERP：connector 不为它另立会话。
  it('resolves the session timezone of every binance market', async () => {
    const provider = createMarketDataProvider({
      source: { ...dataSourceRegistry.binance },
      transport: fakeTransport({
        fetchBars: async (request) => ({
          instrumentId: request.instrument.id,
          period: 'D',
          adjustment: 'none',
          barAggregation: 'original',
          timezone: '',
          olderData: 'unknown',
          items: [],
        }),
      }),
    })
    for (const [id, sessionId] of [
      ['binance:spot:BTCUSDT', 'BINANCE_SPOT'],
      ['binance:perp:BTCUSDT', 'BINANCE_PERP'],
      ['binance:perp:ANTUSDT', 'BINANCE_PERP'],
    ] as const) {
      const series = await provider.bars!.fetch({
        instrument: {
          ...instrument,
          id,
          source: 'binance',
          sessionId,
          exchange: 'BINANCE',
          capabilities: { bars: { periods: ['D'], adjustments: ['none'] } },
        },
        period: 'D',
        adjustment: 'none',
        barAggregation: 'original',
        limit: 10,
      })
      expect(series.timezone).toBe('UTC')
    }
  })

  it('preserves non-empty vector logoUrl from protocol instrument descriptors', async () => {
    const provider = createProvider(
      fakeTransport({
        searchInstruments: async () => ({
          items: [
            { ...wireInstrument, logoUrl: '  https://s3-symbol-logo.tradingview.com/moutai.svg  ' },
            { ...wireInstrument, id: 'gotdx:stock:1:601318', symbol: '601318', logoUrl: '   ' },
          ],
        }),
      }),
    )
    const found = await provider.catalog!.search({ keyword: '60', limit: 5 })
    expect(found[0]?.logoUrl).toBe('https://s3-symbol-logo.tradingview.com/moutai.svg')
    expect(found[1]?.logoUrl).toBeUndefined()
  })
})
