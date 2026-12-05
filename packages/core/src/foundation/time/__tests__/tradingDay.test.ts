/**
 * 交易日划分的契约测试：日界优先取 `dayBoundary`，未配置时回退交易日起点，不读取交易日历。
 */
import { describe, expect, it } from 'vitest'
import { BUILTIN_MARKET_SESSIONS } from '@/foundation/config/marketSession/builtinMarketSessions'
import { createTradingDayIndexer, type TradingDaySession } from '../index'

/** 按市场时区墙钟构造时间戳，避免测试自己换算时区。 */
function wallClock(iso: string): number {
  return new Date(iso).getTime()
}

/** 同一市场下成对的时间戳；`sameDays` 期望同属一交易日，`otherDays` 期望跨交易日。 */
type Pair = readonly [left: string, right: string]

interface CalendarCase {
  readonly name: string
  readonly session: TradingDaySession
  readonly sameDays: readonly Pair[]
  readonly otherDays: readonly Pair[]
}

const CALENDAR_CASES: readonly CalendarCase[] = [
  {
    name: '无夜盘市场按自然日划分，午休属同一天',
    session: { timeZone: 'Asia/Shanghai' },
    sameDays: [['2026-01-05T09:30:00+08:00', '2026-01-05T14:00:00+08:00']],
    otherDays: [['2026-01-02T15:00:00+08:00', '2026-01-05T09:30:00+08:00']],
  },
  {
    name: '连续交易市场按 UTC 零点切分',
    session: { timeZone: 'UTC' },
    sameDays: [['2026-01-05T00:00:00Z', '2026-01-05T23:00:00Z']],
    otherDays: [['2026-01-04T23:59:00Z', '2026-01-05T00:00:00Z']],
  },
  {
    // 上海 00:30 是 UTC 前一天 16:30，必须归入当天。
    name: '按市场时区而非 UTC 归属',
    session: { timeZone: 'Asia/Shanghai' },
    sameDays: [],
    otherDays: [['2026-01-04T23:30:00+08:00', '2026-01-05T00:30:00+08:00']],
  },
  {
    // 纽约 16:00（周日 21:00Z）仍是周五交易日；17:00（22:00Z）起算新交易日。
    name: 'MT5 外汇冬令时按纽约 17:00 切分：22:00 UTC 换日',
    session: BUILTIN_MARKET_SESSIONS['MT5-FX'],
    sameDays: [
      ['2026-12-06T21:00:00Z', '2026-12-05T22:00:00Z'],
      ['2026-12-06T22:00:00Z', '2026-12-07T03:00:00Z'],
    ],
    otherDays: [['2026-12-06T21:00:00Z', '2026-12-06T22:00:00Z']],
  },
  {
    // 夏令时纽约 17:00 是 21:00Z；20:00Z（16:00 EDT）仍属前一交易日。
    name: 'MT5 外汇夏令时按纽约 17:00 切分：21:00 UTC 换日',
    session: BUILTIN_MARKET_SESSIONS['MT5-FX'],
    sameDays: [['2026-06-07T21:30:00Z', '2026-06-08T02:00:00Z']],
    otherDays: [['2026-06-07T20:00:00Z', '2026-06-07T21:00:00Z']],
  },
  {
    name: 'CN 按北京 00:00 跨自然日切分',
    session: BUILTIN_MARKET_SESSIONS.CN,
    sameDays: [['2026-01-05T00:30:00+08:00', '2026-01-05T14:00:00+08:00']],
    otherDays: [['2026-01-04T23:30:00+08:00', '2026-01-05T00:30:00+08:00']],
  },
]

describe('createTradingDayIndexer', () => {
  it('keeps a night session and the following day session in one trading day', () => {
    // 国内商品期货：夜盘 21:00 开盘，跨零点后仍属下一交易日。
    const index = createTradingDayIndexer({
      timeZone: 'Asia/Shanghai',
      tradingDayStartMinute: 1200,
    })
    const nightOpen = wallClock('2026-01-04T21:00:00+08:00')
    const afterMidnight = wallClock('2026-01-05T01:00:00+08:00')
    const daySession = wallClock('2026-01-05T09:00:00+08:00')
    const dayClose = wallClock('2026-01-05T15:00:00+08:00')
    const nextNightOpen = wallClock('2026-01-05T21:00:00+08:00')

    expect(index(afterMidnight)).toBe(index(nightOpen))
    expect(index(daySession)).toBe(index(nightOpen))
    expect(index(dayClose)).toBe(index(nightOpen))
    // 日盘收盘与当晚夜盘之间才是真正的交易日切换。
    expect(index(nextNightOpen)).not.toBe(index(dayClose))
  })

  it.each(CALENDAR_CASES)('$name', ({ session, sameDays, otherDays }) => {
    const index = createTradingDayIndexer(session)
    for (const [left, right] of sameDays)
      expect(index(wallClock(left))).toBe(index(wallClock(right)))
    for (const [left, right] of otherDays)
      expect(index(wallClock(left))).not.toBe(index(wallClock(right)))
  })

  it('跨美国夏令时切换仍按每根 K 线自身的真实墙钟切分', () => {
    const index = createTradingDayIndexer(BUILTIN_MARKET_SESSIONS['MT5-FX'])
    // 2026-11-01 美国夏令时结束：此前 EDT（纽约 17:00 = 21:00Z），此后 EST（= 22:00Z）。
    // 11-04 的 21:30Z 实际是 EST 16:30，仍属前一交易日；固定用 EDT 偏移会误判为 17:30。
    expect(index(wallClock('2026-11-04T21:30:00Z'))).toBe(index(wallClock('2026-11-04T20:00:00Z')))
    expect(index(wallClock('2026-11-04T21:30:00Z'))).not.toBe(
      index(wallClock('2026-11-04T22:00:00Z')),
    )
  })
})
