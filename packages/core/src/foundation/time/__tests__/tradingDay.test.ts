/** Core 交易日入口只做共享实现的薄包装，完整规则由 plot-contracts SSOT 测试覆盖。 */
import { tradingDayIndex } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { createTradingDayIndexer, type TradingDaySession } from '../index'

describe('createTradingDayIndexer', () => {
  it('delegates trading day ownership to the shared plot-contracts implementation', () => {
    const session: TradingDaySession = {
      timeZone: 'America/New_York',
      dayBoundary: { time: '21:00', zone: 'America/New_York' },
    }
    const index = createTradingDayIndexer(session)
    for (const iso of [
      '2026-12-06T20:59:00-05:00',
      '2026-12-06T21:00:00-05:00',
      '2026-12-07T01:00:00-05:00',
      '2026-07-06T21:00:00-04:00',
    ]) {
      const timestamp = Date.parse(iso)
      expect(index(timestamp)).toBe(tradingDayIndex(timestamp, session))
    }
  })

  it('returns NaN for non-finite timestamps', () => {
    const index = createTradingDayIndexer({ timeZone: 'UTC' })
    expect(index(Number.NaN)).toBe(Number.NaN)
    expect(index(Number.POSITIVE_INFINITY)).toBe(Number.NaN)
  })
})
