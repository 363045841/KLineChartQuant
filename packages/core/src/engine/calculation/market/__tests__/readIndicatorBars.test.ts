/** readIndicatorBars：auto 明细周期的解析、预算与模式校验。 */
import { afterEach, describe, expect, it } from 'vitest'
import { type IndicatorBarsRequest, Timeframe } from '@363045841yyt/klinechart-plot-contracts'
import {
  type BarQuery,
  type BarSeries,
  KLineAdjustment,
  KLinePeriod,
  OLDER_DATA_STATUS,
  ORIGINAL_BAR_AGGREGATION,
  type InstrumentDescriptor,
} from '@/data/provider/types.js'
import { MarketDataProviderRegistry } from '@/data/provider/registry.js'
import { createMockMarketDataProvider } from '@/data/provider/__tests__/helpers/providerTestKit.js'
import {
  instrumentKeyFromSpec,
  SERIES_SELECTION_KIND,
  type BarsSelection,
} from '@/data/buffer/seriesSelection.js'
import { createMarketDataService, type MarketDataService } from '@/data/service/index.js'
import type { StreamHub } from '@/data/stream/types.js'
import type { ScriptMarketIdentity } from '@/engine/data/series/types.js'
import { MarketSessionRegistry } from '@/foundation/config/marketSession/marketSessionRegistry.js'
import { createSignal } from '@/foundation/reactivity/signal.js'
import type { KLineData } from '@/foundation/types/price.js'
import { systemClock } from '@/foundation/utils/clock.js'
import { createCalculationMarket } from '../impl/createCalculationMarket.js'
import { NO_OPTION_FEED } from '../types.js'

const MS_PER_HOUR = 3_600_000
const MS_PER_DAY = 86_400_000
/** 主图最后一根日线的时间戳；明细窗口以它为基准往前推。 */
const MAIN_LAST = Date.UTC(2026, 0, 30)

/** 固定 OHLC 的 K 线；用例只关心时间戳。 */
function bar(timestamp: number): KLineData {
  return { timestamp, open: 100, high: 110, low: 90, close: 105, volume: 1_000 }
}

/** 30 根日线主图：窗口与 warmup 都从这段历史推导。 */
const MAIN_BARS: readonly KLineData[] = Array.from({ length: 30 }, (_, index) =>
  bar(MAIN_LAST - (29 - index) * MS_PER_DAY),
)

/** 用例品种：CN 市场模型，声明日线与小时两个周期。 */
const INSTRUMENT: InstrumentDescriptor = {
  id: 'test:sh.600000',
  source: 'test',
  symbol: 'sh.600000',
  name: 'sh.600000',
  instrumentType: 'stock',
  exchange: 'SSE',
  marketModelId: 'CN',
  capabilities: {
    bars: {
      periods: [KLinePeriod.Daily, KLinePeriod.Min60],
      adjustments: [KLineAdjustment.None],
      maxBarsPerRequest: 1000,
    },
  },
}

/** 日线主图的会话身份；auto 明细的下限由这里的 period 决定。 */
const SELECTION: BarsSelection = {
  kind: SERIES_SELECTION_KIND.bars,
  instrumentKey: instrumentKeyFromSpec({ instrument: INSTRUMENT }),
  source: INSTRUMENT.source,
  period: KLinePeriod.Daily,
  adjustment: KLineAdjustment.None,
  aggregation: ORIGINAL_BAR_AGGREGATION,
}

/** 用例会话：主图日线，与 INSTRUMENT 同一品种。 */
const SESSION: ScriptMarketIdentity = { instrument: INSTRUMENT, selection: SELECTION }

/** 不建立实时连接的行情流替身；这些用例只读历史。 */
const inactiveStreamHub: StreamHub = {
  subscribe() {
    throw new Error('Unexpected stream subscription in a history-only test')
  },
  resume() {},
  dispose() {},
}

let service: MarketDataService | null = null

afterEach(() => {
  service?.dispose()
  service = null
})

/** 按查询游标生成一页满额明细；用例靠它验证根数预算而不是真实行情。 */
function pageFor(query: BarQuery): BarSeries {
  const step = query.period === KLinePeriod.Min60 ? MS_PER_HOUR : MS_PER_DAY
  const before = query.beforeTimestamp ?? MAIN_LAST + MS_PER_DAY
  const lastAligned = Math.floor((before - 1) / step) * step
  const data = Array.from({ length: query.limit }, (_, index) =>
    bar(lastAligned - (query.limit - 1 - index) * step),
  )
  return {
    instrumentId: INSTRUMENT.id,
    period: query.period,
    adjustment: query.adjustment,
    aggregation: query.aggregation,
    timezone: 'Asia/Shanghai',
    data,
    olderData: OLDER_DATA_STATUS.EXHAUSTED,
  }
}

/** 一条用例独占的行情读取入口，以及 Provider 收到的查询。 */
interface TestMarket {
  readonly loadBars: (
    request: IndicatorBarsRequest,
  ) => Promise<readonly import('@363045841yyt/klinechart-plot-contracts').Bar[]>
  readonly queries: BarQuery[]
}

/** 构造只装配取数能力的行情服务，返回脚本读取入口。 */
function createTestMarket(): TestMarket {
  const queries: BarQuery[] = []
  const provider = createMockMarketDataProvider({
    source: INSTRUMENT.source,
    capabilities: {
      instrumentTypes: [INSTRUMENT.instrumentType],
      bars: {
        periods: [KLinePeriod.Daily, KLinePeriod.Min60],
        adjustments: [KLineAdjustment.None],
        maxBarsPerRequest: 1000,
      },
    },
    fetchBars: async (query) => {
      queries.push(query)
      return pageFor(query)
    },
  })
  const registry = new MarketDataProviderRegistry()
  registry.register(provider)
  const sessions = new MarketSessionRegistry()
  service = createMarketDataService({
    registry,
    stream: inactiveStreamHub,
    marketSessions: sessions,
    clock: systemClock,
    health: { state: createSignal({}) },
  })
  const data = service
  const market = createCalculationMarket(data, sessions, NO_OPTION_FEED)
  return {
    loadBars: (request) => market(MAIN_BARS, SESSION).loadBars(request),
    queries,
  }
}

describe('readIndicatorBars auto 明细周期', () => {
  it('日线主图按窗口解析出小时明细，根数不超预算', async () => {
    const { loadBars, queries } = createTestMarket()
    const result = await loadBars({
      symbol: INSTRUMENT.symbol,
      timeframe: Timeframe.auto,
      mode: 'lower_tf',
      calcLookbackMinutes: 30 * 1440,
      maxBars: 6000,
    })

    // 日线下限 1 小时，30 天窗口换算 720 根，低于 6000 的预算，因此只取一页小时明细。
    expect(queries.map((query) => query.period)).toEqual([KLinePeriod.Min60])
    expect(queries[0]?.limit).toBe(720)
    expect(result.length).toBeGreaterThan(0)
    expect(result.length).toBeLessThanOrEqual(720)
  })

  it('单页根数取品种声明的连接器上限', async () => {
    const { loadBars, queries } = createTestMarket()
    await loadBars({
      symbol: INSTRUMENT.symbol,
      timeframe: Timeframe.auto,
      mode: 'lower_tf',
      calcLookbackMinutes: 365 * 1440,
      maxBars: 20000,
    })
    // 日线下限 1 小时，预算远大于一页；单页必须用品种声明的 1000，而不是旧常量。
    expect(queries[0]?.limit).toBe(1000)
    expect(queries.every((query) => query.limit === 1000)).toBe(true)
  })

  it('auto 用于 security 模式直接拒绝', async () => {
    const { loadBars, queries } = createTestMarket()
    await expect(
      loadBars({
        symbol: INSTRUMENT.symbol,
        timeframe: Timeframe.auto,
        mode: 'security',
        calcLookbackMinutes: 1440,
      }),
    ).rejects.toThrow('周期 auto 只能用于 request.securityLowerTf')
    expect(queries).toEqual([])
  })
})
