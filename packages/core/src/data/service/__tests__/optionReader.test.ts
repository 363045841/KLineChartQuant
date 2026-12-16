/**
 * 期权数据源接入：能力路由、标的绑定、生命周期与禁用/优先级。
 *
 * 期权是数据源的一种能力，不是独立端口；这里验证它和 K 线源共用注册表与生命周期。
 */
import type {
  OptionChainData,
  OptionIvHistoryData,
  OptionMetricsData,
  OptionSurface,
} from '@363045841yyt/klinechart-plot-contracts'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import { systemClock } from '@/foundation/utils/clock.js'
import { createMarketDataHost, type MarketDataContext } from '../../management/context.js'
import type {
  MarketDataSource,
  OptionCapability,
  OptionDataSource,
  SourceCapabilities,
} from '../../provider/types.js'
import { createMarketDataService, type MarketDataService } from '../index.js'

interface OptionSourceFixture extends MarketDataSource {
  readonly option: OptionDataSource
  readonly capabilities: SourceCapabilities & { option: OptionCapability }
}

let context: MarketDataContext | null = null
let service: MarketDataService | null = null

afterEach(() => {
  service?.dispose()
  service = null
  context?.dispose()
  context = null
})

function startService(): { context: MarketDataContext; service: MarketDataService } {
  const started = createMarketDataHost()
  const market = createMarketDataService({
    health: started.health,
    registry: started.registry,
    stream: started.stream,
    marketSessions: new MarketSessionRegistry(),
    clock: systemClock,
  })
  context = started
  service = market
  return { context: started, service: market }
}

/** 一条空链；用例只关心身份和透传。 */
function chainOf(underlying: string): OptionChainData {
  return {
    underlying,
    capturedAt: 1,
    venue: 'deribit',
    underlyingPrice: 1,
    contracts: [],
    truncated: false,
    status: 'ok',
  }
}

function metricsOf(underlying: string): OptionMetricsData {
  return { underlying, resolution: 'minute', rows: [], truncated: false, status: 'ok' }
}

function ivHistoryOf(underlying: string): OptionIvHistoryData {
  return { underlying, rows: [], truncated: false, status: 'ok' }
}

/** 纯期权源：没有 instruments，也没有 bars。 */
function createOptionSource(options: {
  readonly id?: string
  readonly underlying?: string
  readonly surfaces?: ReadonlyArray<OptionSurface>
  readonly symbols?: ReadonlyArray<string>
} = {}): OptionSourceFixture {
  const id = options.id ?? 'options'
  const underlying = options.underlying ?? 'BTC'
  const surfaces = options.surfaces ?? (['chain', 'metrics', 'ivHistory'] as const)
  const symbols = options.symbols ?? ['BTCUSDT']
  return {
    id,
    name: 'Option data source',
    capabilities: {
      instrumentTypes: ['crypto'],
      option: { surfaces, underlyings: [underlying] },
    },
    option: {
      resolveUnderlying(symbol) {
        return symbols.includes(symbol) ? underlying : null
      },
      readChain: vi.fn(async (request) => chainOf(request.underlying)),
      readMetrics: vi.fn(async (request) => metricsOf(request.underlying)),
      readIvHistory: vi.fn(async (request) => ivHistoryOf(request.underlying)),
    },
  }
}

describe('期权数据源', () => {
  it('只注册期权能力即可解析 reader，未知品种返回 null', () => {
    const started = startService()
    const source = createOptionSource()
    started.context.registerDataSource(source)

    const reader = started.service.optionFor('BTCUSDT')
    expect(reader?.underlying).toBe('BTC')
    expect(started.service.optionFor('ETHUSDT')).toBeNull()
    expect(started.service.optionFor('AAPL')).toBeNull()
  })

  it('reader 绑定标的，请求里不再重复 underlying', async () => {
    const started = startService()
    const source = createOptionSource()
    started.context.registerDataSource(source)
    const reader = started.service.optionFor('BTCUSDT')
    if (reader === null) throw new Error('缺少 reader')

    await reader.chain({ expiry: '2026-12-25', limit: 2 })
    await reader.metrics({ resolution: 'hour', days: 30 })
    await reader.ivHistory({ days: 400 })

    expect(source.option.readChain).toHaveBeenCalledWith(
      { underlying: 'BTC', expiry: '2026-12-25', limit: 2 },
      expect.any(AbortSignal),
    )
    expect(source.option.readMetrics).toHaveBeenCalledWith(
      { underlying: 'BTC', resolution: 'hour', days: 30 },
      expect.any(AbortSignal),
    )
    expect(source.option.readIvHistory).toHaveBeenCalledWith(
      { underlying: 'BTC', days: 400 },
      expect.any(AbortSignal),
    )
  })

  it('优先级高的源先解析', () => {
    const started = startService()
    const low = createOptionSource({ id: 'options-low', underlying: 'BTC-LOW' })
    const high = createOptionSource({ id: 'options-high', underlying: 'BTC-HIGH' })
    started.context.registerDataSource(low)
    started.context.registerDataSource(high)
    started.context.registry.setConfig('options-high', { priority: 10 })

    expect(started.service.optionFor('BTCUSDT')?.underlying).toBe('BTC-HIGH')
  })

  it('禁用的源不参与解析', () => {
    const started = startService()
    started.context.registerDataSource(createOptionSource())
    started.context.registry.setConfig('options', { enabled: false })
    expect(started.service.optionFor('BTCUSDT')).toBeNull()
  })

  it('能力声明与实现不一致时注册失败', () => {
    const started = startService()
    const source = {
      id: 'broken',
      name: 'Broken option source',
      capabilities: { instrumentTypes: ['crypto'] },
      option: {
        resolveUnderlying: () => 'BTC',
        readChain: async () => chainOf('BTC'),
        readMetrics: async () => metricsOf('BTC'),
        readIvHistory: async () => ivHistoryOf('BTC'),
      },
    } satisfies MarketDataSource

    expect(() => started.context.registerDataSource(source)).toThrow(
      'Option capability must match',
    )
  })

  it('宿主释放后，在途读取被取消', async () => {
    const started = startService()
    started.context.registerDataSource(createOptionSource())
    const reader = started.service.optionFor('BTCUSDT')
    if (reader === null) throw new Error('缺少 reader')

    started.context.dispose()
    context = null
    await expect(reader.metrics()).rejects.toThrow()
  })
})
