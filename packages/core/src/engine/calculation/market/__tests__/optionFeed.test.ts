/**
 * 期权取数端口：未注入时归一化为空端口，注入时请求、信号与返回值原样透传。
 *
 * 用例守住两件事：core 不再自己发 HTTP 请求；端口边界不做二次映射。
 */
import type {
  OptionHistoricalRow,
  OptionLevelsRequest,
  OptionLevelsRow,
  OptionVolHistoryRow,
} from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it, vi } from 'vitest'
import { MarketDataContext } from '@/data/management/context.js'
import { createDefinitionRegistry } from '@/engine/indicators/registry/impl/createDefinitionRegistry.js'
import { createMarketRuntime } from '@/engine/runtime/index.js'
import { systemClock } from '@/foundation/utils/clock.js'
import { createCalculationMarket } from '../impl/createCalculationMarket.js'
import { NO_OPTION_FEED, type OptionFeed } from '../types.js'

/** 一条最小可用的期权关键位行；用例只关心身份而不是字段口径。 */
function optionRow(capturedAt: number): OptionLevelsRow {
  return {
    capturedAt,
    nearTermExpiryIso: '2026-12-25',
    nearTermDteDays: 15,
    atmIvPercent: 44.4,
    spotIndex: 90_000,
    gammaFlipUsd: 88_000,
    gammaFlipSource: 'near-term',
    callWallUsd: 95_000,
    putWallUsd: 85_000,
    callGammaWallUsd: 94_000,
    putGammaWallUsd: 86_000,
    maxPainUsd: 90_000,
    sigmaLowerUsd: 84_000,
    sigmaUpperUsd: 96_000,
    sigma2LowerUsd: 78_000,
    sigma2UpperUsd: 102_000,
    allChainGammaFlipUsd: 89_000,
    allChainCallWallUsd: 96_000,
    allChainPutWallUsd: 84_000,
    allChainMaxPainUsd: 90_000,
    putCallOiRatio: 0.8,
    allChainPutCallOiRatio: 0.9,
  }
}

/** 一条最小可用的波动率历史行。 */
function volRow(capturedAt: number): OptionVolHistoryRow {
  return {
    day: '2026-12-10',
    capturedAt,
    atmIvPercent: 45.1,
    nearTermIvPercent: 46.2,
    skew25dVolPoints: 1.3,
    indexSpreadRatio: 0.012,
  }
}

/** 一条最小可用的历史聚合位行。 */
function historicalRow(capturedAt: number): OptionHistoricalRow {
  return {
    capturedAt,
    gammaFlipUsd: 87_000,
    allChainGammaFlipUsd: null,
    callWallUsd: 95_000,
    putWallUsd: 85_000,
    maxPainUsd: 90_000,
    spotUsd: 89_500,
  }
}

describe('期权取数端口', () => {
  it('未注入数据端时运行时归一化为空端口，三条序列都返回空数组且不发请求', async () => {
    const fetchSpy = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    const market = new MarketDataContext()
    const runtime = createMarketRuntime({
      market,
      definitions: createDefinitionRegistry(),
      clock: systemClock,
    })
    try {
      expect(runtime.optionFeed).toBe(NO_OPTION_FEED)
      const context = createCalculationMarket(
        runtime.data,
        runtime.marketSessions,
        runtime.optionFeed,
      )([], undefined)
      // 没有会话身份时映射取空串，得到「本图没有期权数据」。
      expect(context.optionUnderlying).toBeNull()
      await expect(context.loadOptionLevels({ underlying: 'BTC' })).resolves.toEqual([])
      await expect(context.loadOptionVolHistory({ underlying: 'BTC' })).resolves.toEqual([])
      await expect(context.loadOptionHistorical({ underlying: 'BTC' })).resolves.toEqual([])
      // 未注入时根本不发请求：空是构造结果，不是请求失败后的兜底。
      expect(fetchSpy).not.toHaveBeenCalled()
    } finally {
      runtime.dispose()
      market.dispose()
      vi.unstubAllGlobals()
    }
  })

  it('注入数据端时请求、信号与返回值原样透传，端口不做二次映射', async () => {
    const levelsRows: readonly OptionLevelsRow[] = [optionRow(1_700_000_000_000)]
    const volRows: readonly OptionVolHistoryRow[] = [volRow(1_700_000_000_000)]
    const historicalRows: readonly OptionHistoricalRow[] = [historicalRow(1_700_000_000_000)]
    const feed: OptionFeed = {
      loadLevels: vi.fn(async () => levelsRows),
      loadVolHistory: vi.fn(async () => volRows),
      loadHistorical: vi.fn(async () => historicalRows),
    }
    const market = new MarketDataContext()
    const runtime = createMarketRuntime({
      market,
      definitions: createDefinitionRegistry(),
      clock: systemClock,
      optionFeed: feed,
    })
    try {
      expect(runtime.optionFeed).toBe(feed)
      const context = createCalculationMarket(
        runtime.data,
        runtime.marketSessions,
        runtime.optionFeed,
      )([], undefined)
      const controller = new AbortController()
      const levelsRequest: OptionLevelsRequest = { underlying: 'BTC', historyLimit: 10 }
      const volRequest = { underlying: 'BTC', days: 30 }
      const historicalRequest = { underlying: 'BTC', days: 120 }

      await expect(context.loadOptionLevels(levelsRequest, controller.signal)).resolves.toBe(
        levelsRows,
      )
      await expect(context.loadOptionVolHistory(volRequest, controller.signal)).resolves.toBe(
        volRows,
      )
      await expect(
        context.loadOptionHistorical(historicalRequest, controller.signal),
      ).resolves.toBe(historicalRows)
      expect(feed.loadLevels).toHaveBeenCalledWith(levelsRequest, controller.signal)
      expect(feed.loadVolHistory).toHaveBeenCalledWith(volRequest, controller.signal)
      expect(feed.loadHistorical).toHaveBeenCalledWith(historicalRequest, controller.signal)
    } finally {
      runtime.dispose()
      market.dispose()
    }
  })
})
