/** 时间 API：交易日身份、会话归属与周期边界统一从 dayBoundary 派生。 */
import { describe, expect, it, vi } from 'vitest'
import type { ScriptMarketSession, ScriptTimeContext } from '../time.js'
import { timeValue } from '../timeApi.js'

const HOUR = 3_600_000

/** 构造脚本时间上下文；周期只影响默认查询，不影响会话规则。 */
function context(session: ScriptMarketSession, period = '60'): ScriptTimeContext {
  return { period, session }
}

/** 全天连续交易的市场；用于 DST、秒级分桶与缓存复用测试。 */
function continuous(timeZone: string): ScriptTimeContext {
  return context({ timeZone, sessions: [{ open: 0, close: 1440 }] })
}

const US_23_5: ScriptMarketSession = {
  timeZone: 'America/New_York',
  dayBoundary: { time: '21:00', zone: 'America/New_York' },
  sessions: [{ open: 570, close: 960 }],
  premarket: [{ open: 240, close: 570 }],
  postmarket: [{ open: 960, close: 1200 }],
  overnight: [{ open: 1260, close: 1680 }],
  tradingDays: [1, 2, 3, 4, 5],
  calendars: [
    {
      year: 2026,
      closedDates: ['2026-01-19', '2026-11-26'],
      specialSessions: [{ date: '2026-11-27', sessions: [{ open: 570, close: 780 }] }],
    },
  ],
}

const US = context(US_23_5)

interface SessionPoint {
  readonly iso: string
  readonly flag: 'market' | 'premarket' | 'postmarket' | 'overnight' | null
  readonly tradingDay?: string
}

/** 23/5 在 EST、EDT、周末、休市日与早收日上的单点语义。 */
const US_POINTS: readonly SessionPoint[] = [
  { iso: '2026-12-06T20:59:00-05:00', flag: null },
  { iso: '2026-12-06T21:00:00-05:00', flag: 'overnight', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T01:00:00-05:00', flag: 'overnight', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T03:59:00-05:00', flag: 'overnight', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T04:00:00-05:00', flag: 'premarket', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T09:29:00-05:00', flag: 'premarket', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T09:30:00-05:00', flag: 'market', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T15:59:00-05:00', flag: 'market', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T16:00:00-05:00', flag: 'postmarket', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T19:59:00-05:00', flag: 'postmarket', tradingDay: '2026-12-07' },
  { iso: '2026-12-07T20:00:00-05:00', flag: null, tradingDay: '2026-12-07' },
  { iso: '2026-12-07T20:59:00-05:00', flag: null, tradingDay: '2026-12-07' },
  { iso: '2026-12-07T21:00:00-05:00', flag: 'overnight', tradingDay: '2026-12-08' },
  { iso: '2026-12-08T03:59:00-05:00', flag: 'overnight', tradingDay: '2026-12-08' },
  { iso: '2026-12-08T04:00:00-05:00', flag: 'premarket', tradingDay: '2026-12-08' },
  { iso: '2026-12-11T19:59:00-05:00', flag: 'postmarket', tradingDay: '2026-12-11' },
  { iso: '2026-12-11T20:00:00-05:00', flag: null },
  { iso: '2026-12-11T21:00:00-05:00', flag: null },
  { iso: '2026-12-12T10:00:00-05:00', flag: null },
  { iso: '2026-12-12T21:00:00-05:00', flag: null },
  { iso: '2026-12-13T20:59:00-05:00', flag: null },
  { iso: '2026-12-13T21:00:00-05:00', flag: 'overnight', tradingDay: '2026-12-14' },
  { iso: '2026-01-18T21:00:00-05:00', flag: null, tradingDay: '2026-01-19' },
  { iso: '2026-01-19T01:00:00-05:00', flag: null, tradingDay: '2026-01-19' },
  { iso: '2026-01-19T10:00:00-05:00', flag: null, tradingDay: '2026-01-19' },
  { iso: '2026-01-19T21:00:00-05:00', flag: 'overnight', tradingDay: '2026-01-20' },
  { iso: '2026-11-27T09:30:00-05:00', flag: 'market', tradingDay: '2026-11-27' },
  { iso: '2026-11-27T12:59:00-05:00', flag: 'market', tradingDay: '2026-11-27' },
  { iso: '2026-11-27T13:00:00-05:00', flag: null, tradingDay: '2026-11-27' },
  { iso: '2026-11-27T16:30:00-05:00', flag: 'postmarket', tradingDay: '2026-11-27' },
  { iso: '2026-11-27T21:00:00-05:00', flag: null },
  { iso: '2026-07-05T21:00:00-04:00', flag: 'overnight', tradingDay: '2026-07-06' },
  { iso: '2026-07-06T01:00:00-04:00', flag: 'overnight', tradingDay: '2026-07-06' },
  { iso: '2026-07-06T04:00:00-04:00', flag: 'premarket', tradingDay: '2026-07-06' },
  { iso: '2026-07-06T09:30:00-04:00', flag: 'market', tradingDay: '2026-07-06' },
  { iso: '2026-07-06T16:00:00-04:00', flag: 'postmarket', tradingDay: '2026-07-06' },
  { iso: '2026-07-06T20:30:00-04:00', flag: null, tradingDay: '2026-07-06' },
  { iso: '2026-07-06T21:00:00-04:00', flag: 'overnight', tradingDay: '2026-07-07' },
]

type SessionFlags = Record<'market' | 'premarket' | 'postmarket' | 'overnight', boolean>

const CLOSED_FLAGS: SessionFlags = {
  market: false,
  premarket: false,
  postmarket: false,
  overnight: false,
}

/** 读取四个会话标记；单点只允许命中至多一个时段。 */
function flagsAt(iso: string): SessionFlags {
  const timestamp = Date.parse(iso)
  return {
    market: timeValue(US, 'market', '', timestamp) === 1,
    premarket: timeValue(US, 'premarket', '', timestamp) === 1,
    postmarket: timeValue(US, 'postmarket', '', timestamp) === 1,
    overnight: timeValue(US, 'overnight', '', timestamp) === 1,
  }
}

/** 把单个时段名转换为标记快照。 */
function onlyFlag(flag: SessionPoint['flag']): SessionFlags {
  return flag === null ? CLOSED_FLAGS : { ...CLOSED_FLAGS, [flag]: true }
}

describe('time API wall clock and bounded reuse', () => {
  it('reuses wall clock parts across repeated history queries', () => {
    const ctx = continuous('Etc/GMT-3')
    const timestamp = Date.UTC(2026, 0, 5)
    const format = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts')
    try {
      for (let pass = 0; pass < 2; pass++) {
        for (let index = 0; index < 1000; index++) {
          const time = timestamp + index * 60_000
          expect(timeValue(ctx, 'close', '1', time)).toBe(time + 60_000)
          expect(timeValue(ctx, 'open', 'D', time)).toBe(Date.UTC(2026, 0, 4, 21))
        }
      }
      expect(format.mock.calls.length).toBeLessThan(1500)
    } finally {
      format.mockRestore()
    }
  })

  it('keeps second, tick and historical timezone precision', () => {
    const ctx = continuous('UTC')
    const time = Date.UTC(2026, 0, 5)
    expect(timeValue(ctx, 'open', '5S', time + 12_345)).toBe(time + 10_000)
    expect(timeValue(ctx, 'close', '5S', time + 17_999)).toBe(time + 20_000)
    expect(timeValue(ctx, 'open', '1', time + 59_999)).toBe(time)
    expect(timeValue(ctx, 'open', '1', time + 60_000)).toBe(time + 60_000)

    const historical = context({
      timeZone: 'Asia/Shanghai',
      sessions: [{ open: 570, close: 960 }],
    })
    // 1900 年上海采用 UTC+08:05:43；UTC 的同一分钟内可跨当地午夜。
    const midnight = Date.UTC(1900, 0, 1, 15, 54, 17)
    expect(timeValue(historical, 'open', 'D', midnight - 1)).not.toBe(
      timeValue(historical, 'open', 'D', midnight),
    )
  })

  it('preserves DST transitions for continuous and split sessions', () => {
    const ctx = continuous('America/New_York')
    const daySpan = (iso: string) => {
      const timestamp = Date.parse(iso)
      return timeValue(ctx, 'close', 'D', timestamp) - timeValue(ctx, 'open', 'D', timestamp)
    }
    expect(daySpan('2026-03-08T17:00:00Z')).toBe(23 * HOUR)
    expect(daySpan('2026-11-01T17:00:00Z')).toBe(25 * HOUR)

    const overnight = context({
      timeZone: 'UTC',
      dayBoundary: { time: '18:00', zone: 'UTC' },
      sessions: [{ open: 1080, close: 2460 }],
    })
    const sunday = Date.parse('2026-01-04T20:00:00Z')
    const monday = Date.parse('2026-01-05T08:00:00Z')
    expect(timeValue(overnight, 'tradingday', '', sunday)).toBe(Date.UTC(2026, 0, 5))
    expect(timeValue(overnight, 'open', 'D', sunday)).toBe(Date.parse('2026-01-04T18:00:00Z'))
    expect(timeValue(overnight, 'open', 'D', monday)).toBe(Date.parse('2026-01-04T18:00:00Z'))
  })

  it('rejects missing context and keeps non-finite timestamps as NaN', () => {
    expect(() => timeValue(undefined, 'open', 'D', 0)).toThrow('市场交易时段')
    expect(timeValue(US, 'open', 'D', Number.NaN)).toBe(Number.NaN)
  })
})

describe('US 23/5 session flags and trading day ownership', () => {
  it.each(US_POINTS)('$iso -> $flag ($tradingDay)', ({ iso, flag, tradingDay }) => {
    expect(flagsAt(iso)).toEqual(onlyFlag(flag))
    if (tradingDay !== undefined) {
      expect(timeValue(US, 'tradingday', '', Date.parse(iso))).toBe(
        Date.parse(`${tradingDay}T00:00:00Z`),
      )
    }
  })
})

describe('period boundaries follow trading day instead of active session', () => {
  it('uses all sessions of a trading day as the D envelope and changes at 21:00 ET', () => {
    const sundayOpen = Date.parse('2026-12-06T21:00:00-05:00')
    const mondayClose = Date.parse('2026-12-07T20:00:00-05:00')
    const openD = (timestamp: number) => timeValue(US, 'open', 'D', timestamp)
    const closeD = (timestamp: number) => timeValue(US, 'close', 'D', timestamp)

    for (const point of [
      '2026-12-06T21:00:00-05:00',
      '2026-12-07T01:00:00-05:00',
      '2026-12-07T09:30:00-05:00',
      '2026-12-07T20:00:00-05:00',
      '2026-12-07T20:30:00-05:00',
    ]) {
      const timestamp = Date.parse(point)
      expect(openD(timestamp)).toBe(sundayOpen)
      expect(closeD(timestamp)).toBe(mondayClose)
    }

    const fridayClose = Date.parse('2026-12-11T19:59:00-05:00')
    const tuesdayOpen = Date.parse('2026-12-07T21:00:00-05:00')
    const tuesdayClose = Date.parse('2026-12-08T20:00:00-05:00')
    expect(openD(fridayClose)).not.toBe(openD(sundayOpen))
    expect(openD(sundayOpen)).not.toBe(openD(tuesdayOpen))
    expect(openD(tuesdayOpen)).toBe(tuesdayOpen)
    expect(closeD(tuesdayOpen)).toBe(tuesdayClose)
  })

  it('keeps regular-session special early close on D envelope when no extended sessions exist', () => {
    const regularOnly = context({
      timeZone: 'America/New_York',
      sessions: [{ open: 570, close: 960 }],
      tradingDays: [1, 2, 3, 4, 5],
      calendars: [
        {
          year: 2026,
          closedDates: [],
          specialSessions: [
            { date: '2026-11-27', sessions: [{ open: 570, close: 780 }] },
          ],
        },
      ],
    })
    const timestamp = Date.parse('2026-11-27T15:00:00-05:00')
    expect(timeValue(regularOnly, 'open', 'D', timestamp)).toBe(
      Date.parse('2026-11-27T09:30:00-05:00'),
    )
    expect(timeValue(regularOnly, 'close', 'D', timestamp)).toBe(
      Date.parse('2026-11-27T13:00:00-05:00'),
    )
  })

  it('anchors weekly and monthly boundaries on dayBoundary trading days', () => {
    const timestamp = Date.parse('2026-12-06T21:00:00-05:00')
    expect(timeValue(US, 'open', 'W', timestamp)).toBe(timestamp)
    expect(timeValue(US, 'close', 'W', timestamp)).toBe(
      Date.parse('2026-12-13T21:00:00-05:00'),
    )
    expect(timeValue(US, 'open', 'M', timestamp)).toBe(
      Date.parse('2026-11-30T21:00:00-05:00'),
    )
    expect(timeValue(US, 'close', 'M', timestamp)).toBe(
      Date.parse('2026-12-31T21:00:00-05:00'),
    )
  })

  it('supports custom sessions and timezone overrides without natural-day fallback', () => {
    const ctx = context({
      timeZone: 'America/New_York',
      sessions: [{ open: 570, close: 960 }],
      tradingDays: [1, 2, 3, 4, 5],
    })
    const monday = Date.parse('2026-01-05T15:00:00Z')
    expect(timeValue(ctx, 'open', 'D', monday, '0930-1600:23456')).toBe(
      Date.parse('2026-01-05T14:30:00Z'),
    )
    expect(timeValue(ctx, 'open', 'D', monday, '0930-1600:23456', 'UTC')).toBe(
      Date.parse('2026-01-05T09:30:00Z'),
    )
    expect(timeValue(ctx, 'open', 'D', Date.parse('2026-01-03T15:00:00Z'), '0930-1600:23456')).toBe(
      Number.NaN,
    )

    const utc = context({ timeZone: 'UTC', sessions: [{ open: 570, close: 960 }] })
    // 自定义跨午夜时段按起始日归属，次日 00:59 仍命中周一的 23:00–01:00。
    const spillover = Date.parse('2026-01-06T00:59:00Z')
    expect(timeValue(utc, 'market', '', spillover, '2300-0100:2')).toBe(1)
    expect(timeValue(utc, 'open', 'D', spillover, '2300-0100:2')).toBe(
      Date.parse('2026-01-05T23:00:00Z'),
    )
    expect(timeValue(utc, 'close', 'D', spillover, '2300-0100:2')).toBe(
      Date.parse('2026-01-06T01:00:00Z'),
    )
    expect(timeValue(utc, 'market', '', Date.parse('2026-01-06T01:00:00Z'), '2300-0100:2')).toBe(0)
  })
})
