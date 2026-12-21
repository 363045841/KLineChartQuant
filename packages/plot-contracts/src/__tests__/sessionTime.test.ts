/** 交易日归属 SSOT：dayBoundary 决定交易日期，不读取活动时段或交易日历。 */
import { describe, expect, it } from 'vitest'
import { tradingDayIndex } from '../sessionTime.js'

interface TradingDayCase {
  readonly name: string
  readonly session: Parameters<typeof tradingDayIndex>[1]
  readonly points: ReadonlyArray<{ readonly iso: string; readonly tradingDate: string }>
}

const CASES: readonly TradingDayCase[] = [
  {
    name: '省略 dayBoundary 时按市场时区自然日划分',
    session: { timeZone: 'Asia/Shanghai' },
    points: [
      { iso: '2026-01-04T23:30:00+08:00', tradingDate: '2026-01-04' },
      { iso: '2026-01-05T00:30:00+08:00', tradingDate: '2026-01-05' },
      { iso: '2026-01-05T23:59:00+08:00', tradingDate: '2026-01-05' },
    ],
  },
  {
    name: '商品期货 20:00 日界把夜盘和次日日盘归入同一交易日',
    session: {
      timeZone: 'Asia/Shanghai',
      dayBoundary: { time: '20:00', zone: 'Asia/Shanghai' },
    },
    points: [
      { iso: '2026-01-04T20:00:00+08:00', tradingDate: '2026-01-05' },
      { iso: '2026-01-05T01:00:00+08:00', tradingDate: '2026-01-05' },
      { iso: '2026-01-05T09:00:00+08:00', tradingDate: '2026-01-05' },
      { iso: '2026-01-05T15:00:00+08:00', tradingDate: '2026-01-05' },
      { iso: '2026-01-05T20:00:00+08:00', tradingDate: '2026-01-06' },
    ],
  },
  {
    name: '美股 21:00 ET 日界在 EST 与 EDT 下都按真实墙钟切换',
    session: {
      timeZone: 'America/New_York',
      dayBoundary: { time: '21:00', zone: 'America/New_York' },
    },
    points: [
      { iso: '2026-12-06T20:59:00-05:00', tradingDate: '2026-12-06' },
      { iso: '2026-12-06T21:00:00-05:00', tradingDate: '2026-12-07' },
      { iso: '2026-12-07T20:59:00-05:00', tradingDate: '2026-12-07' },
      { iso: '2026-12-07T21:00:00-05:00', tradingDate: '2026-12-08' },
      { iso: '2026-07-05T20:59:00-04:00', tradingDate: '2026-07-05' },
      { iso: '2026-07-05T21:00:00-04:00', tradingDate: '2026-07-06' },
      { iso: '2026-07-06T20:59:00-04:00', tradingDate: '2026-07-06' },
      { iso: '2026-07-06T21:00:00-04:00', tradingDate: '2026-07-07' },
    ],
  },
  {
    name: '连续交易市场按 UTC 自然日切分',
    session: {
      timeZone: 'UTC',
      dayBoundary: { time: '00:00', zone: 'UTC' },
    },
    points: [
      { iso: '2026-01-04T23:59:00Z', tradingDate: '2026-01-04' },
      { iso: '2026-01-05T00:00:00Z', tradingDate: '2026-01-05' },
      { iso: '2026-01-05T23:59:00Z', tradingDate: '2026-01-05' },
    ],
  },
]

describe('tradingDayIndex', () => {
  it.each(CASES)('$name', ({ session, points }) => {
    for (const { iso, tradingDate } of points) {
      expect(tradingDayIndex(Date.parse(iso), session)).toBe(
        Date.parse(`${tradingDate}T00:00:00Z`) / 86_400_000,
      )
    }
  })

  it('returns NaN for non-finite timestamps', () => {
    expect(tradingDayIndex(Number.NaN, { timeZone: 'UTC' })).toBe(Number.NaN)
    expect(tradingDayIndex(Number.POSITIVE_INFINITY, { timeZone: 'UTC' })).toBe(Number.NaN)
  })
})
