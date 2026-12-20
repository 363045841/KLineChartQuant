/** 时间换算必须保留交易边界语义，并复用重复历史查询。 */
import { describe, expect, it, vi } from 'vitest'
import type { ScriptMarketSession, ScriptTimeContext } from '../time.js'
import { timeValue } from '../timeApi.js'

/** 同一市场配置在多种图表周期中共享，缓存不能依赖 context 或 period 的身份。 */
function clock(timeZone: string, period = '5'): ScriptTimeContext {
  return { period, session: { timeZone, sessions: [{ open: 0, close: 1440 }] } }
}

describe('time API bounded reuse', () => {
  it('reuses exchange boundaries and parsed minutes across repeated PVP history', () => {
    const context = clock('Etc/GMT-3')
    const timestamp = Date.UTC(2026, 0, 5)
    const format = vi.spyOn(Intl.DateTimeFormat.prototype, 'formatToParts')
    try {
      for (let pass = 0; pass < 2; pass++) {
        for (let index = 0; index < 1000; index++) {
          const time = timestamp + index * 60_000
          expect(timeValue(context, 'close', '1', time)).toBe(time + 60_000)
          expect(timeValue(context, 'open', 'D', time)).toBe(Date.UTC(2026, 0, 4, 21))
        }
      }
      // 两轮相同历史只解析一次当地字段；允许实现细节带来的少量额外调用。
      expect(format.mock.calls.length).toBeLessThan(1500)
    } finally {
      format.mockRestore()
    }
  })

  it('keeps second, tick and historical timezone precision', () => {
    const context = clock('UTC')
    const time = Date.UTC(2026, 0, 5)
    expect(timeValue(context, 'open', '5S', time + 12_345)).toBe(time + 10_000)
    expect(timeValue(context, 'close', '5S', time + 17_999)).toBe(time + 20_000)
    expect(timeValue(context, 'open', '1', time + 59_999)).toBe(time)
    expect(timeValue(context, 'open', '1', time + 60_000)).toBe(time + 60_000)
    const historical: ScriptTimeContext = {
      period: '1',
      session: {
        timeZone: 'Asia/Shanghai',
        sessions: [{ open: 570, close: 960 }],
      },
    }
    // 1900 年上海采用 UTC+08:05:43；UTC 的同一分钟内可跨当地午夜。
    const midnight = Date.UTC(1900, 0, 1, 15, 54, 17)
    expect(timeValue(historical, 'open', 'D', midnight - 1)).not.toBe(
      timeValue(historical, 'open', 'D', midnight),
    )
  })

  it('preserves DST transitions and overnight weekday ownership', () => {
    const context = clock('America/New_York')
    expect(
      timeValue(context, 'close', 'D', Date.UTC(2026, 2, 8, 17)) -
        timeValue(context, 'open', 'D', Date.UTC(2026, 2, 8, 17)),
    ).toBe(23 * 3600000)
    expect(
      timeValue(context, 'close', 'D', Date.UTC(2026, 10, 1, 17)) -
        timeValue(context, 'open', 'D', Date.UTC(2026, 10, 1, 17)),
    ).toBe(25 * 3600000)
    const overnight: ScriptTimeContext = {
      period: '60',
      session: {
        timeZone: 'UTC',
        sessions: [{ open: 1080, close: 2460 }],
        tradingDays: [0, 1, 2, 3, 4],
      },
    }
    expect(timeValue(overnight, 'open', 'D', Date.UTC(2026, 0, 4, 20))).toBe(
      Date.UTC(2026, 0, 4, 18),
    )
    expect(timeValue(overnight, 'open', 'D', Date.UTC(2026, 0, 5, 8))).toBe(
      Date.UTC(2026, 0, 4, 18),
    )
  })

  it('isolates special calendars, custom sessions, overrides and replaced configurations', () => {
    const context: ScriptTimeContext = {
      period: '60',
      session: {
        timeZone: 'America/New_York',
        sessions: [{ open: 570, close: 960 }],
        tradingDays: [1, 2, 3, 4, 5],
        premarket: [{ open: 240, close: 570 }],
        postmarket: [{ open: 960, close: 1200 }],
        calendars: [
          {
            year: 2026,
            closedDates: ['2026-01-01'],
            specialSessions: [{ date: '2026-11-27', sessions: [{ open: 570, close: 780 }] }],
          },
        ],
      },
    }
    expect(timeValue(context, 'market', '', Date.UTC(2026, 0, 1, 15))).toBe(0)
    expect(timeValue(context, 'close', 'D', Date.UTC(2026, 10, 27, 15))).toBe(
      Date.UTC(2026, 10, 27, 18),
    )
    expect(timeValue(context, 'premarket', '', Date.UTC(2026, 0, 5, 13))).toBe(1)
    expect(timeValue(context, 'postmarket', '', Date.UTC(2026, 0, 5, 22))).toBe(1)
    const time = Date.UTC(2026, 0, 5, 15)
    expect(timeValue(context, 'open', 'D', time, '0930-1600:23456')).toBe(
      Date.UTC(2026, 0, 5, 14, 30),
    )
    expect(timeValue(context, 'open', 'D', time, '0930-1600:23456', 'UTC')).toBe(
      Date.UTC(2026, 0, 5, 9, 30),
    )
    const replaced: ScriptTimeContext = {
      ...context,
      session: { ...context.session, sessions: [{ open: 600, close: 960 }] },
    }
    expect(timeValue(replaced, 'open', 'D', time)).toBe(Date.UTC(2026, 0, 5, 15))
    expect(timeValue(context, 'open', 'D', time)).toBe(Date.UTC(2026, 0, 5, 14, 30))
  })
})

/** US 23/5：常规盘仍为09:30–16:00，扩展时段独立声明，交易日由21:00 dayBoundary 切分。 */
function us23h5(
  calendars: ScriptMarketSession['calendars'] = [
    {
      year: 2026,
      closedDates: ['2026-01-19', '2026-11-26'],
      specialSessions: [{ date: '2026-11-27', sessions: [{ open: 570, close: 780 }] }],
    },
  ],
): ScriptTimeContext {
  return {
    period: '60',
    session: {
      timeZone: 'America/New_York',
      dayBoundary: { time: '21:00', zone: 'America/New_York' },
      sessions: [{ open: 570, close: 960 }],
      premarket: [{ open: 240, close: 570 }],
      postmarket: [{ open: 960, close: 1200 }],
      overnight: [{ open: 1260, close: 1680 }],
      tradingDays: [1, 2, 3, 4, 5],
      calendars,
    },
  }
}

describe('US 23/5 sessions and overnight ownership', () => {
  const context = us23h5()
  const allClosed = { market: false, premarket: false, postmarket: false, overnight: false }
  const only = (
    flag: 'market' | 'premarket' | 'postmarket' | 'overnight',
  ): { market: boolean; premarket: boolean; postmarket: boolean; overnight: boolean } => ({
    market: false,
    premarket: false,
    postmarket: false,
    overnight: false,
    [flag]: true,
  })

  it('maps EST Sunday night and Monday daytime to the same Monday trading day', () => {
    expect(flagsOf(context, '2026-12-07T01:59:00Z')).toEqual(allClosed) // Sun 20:59 EST
    const sundayOpen = Date.parse('2026-12-07T02:00:00Z') // Sun 21:00 EST
    expect(flagsOf(context, '2026-12-07T02:00:00Z')).toEqual(only('overnight'))
    expect(timeValue(context, 'tradingday', '', sundayOpen)).toBe(Date.UTC(2026, 11, 7))
    expect(flagsOf(context, '2026-12-07T06:00:00Z')).toEqual(only('overnight')) // Mon 01:00 EST
    expect(timeValue(context, 'tradingday', '', Date.parse('2026-12-07T06:00:00Z'))).toBe(
      Date.UTC(2026, 11, 7),
    )
    expect(flagsOf(context, '2026-12-07T08:59:00Z')).toEqual(only('overnight')) // Mon 03:59 EST
    expect(flagsOf(context, '2026-12-07T09:00:00Z')).toEqual(only('premarket')) // Mon 04:00 EST
    expect(flagsOf(context, '2026-12-07T14:29:00Z')).toEqual(only('premarket')) // Mon 09:29 EST
    expect(flagsOf(context, '2026-12-07T14:30:00Z')).toEqual(only('market')) // Mon 09:30 EST
    expect(flagsOf(context, '2026-12-07T20:59:00Z')).toEqual(only('market')) // Mon 15:59 EST
    expect(flagsOf(context, '2026-12-07T21:00:00Z')).toEqual(only('postmarket')) // Mon 16:00 EST
    expect(flagsOf(context, '2026-12-08T00:59:00Z')).toEqual(only('postmarket')) // Mon 19:59 EST
    expect(flagsOf(context, '2026-12-08T01:00:00Z')).toEqual(allClosed) // Mon 20:00 EST pause
    expect(flagsOf(context, '2026-12-08T01:30:00Z')).toEqual(allClosed) // Mon 20:30 EST pause
    expect(flagsOf(context, '2026-12-08T01:59:00Z')).toEqual(allClosed) // Mon 20:59 EST pause
    const mondayNight = Date.parse('2026-12-08T02:00:00Z') // Mon 21:00 EST
    expect(flagsOf(context, '2026-12-08T02:00:00Z')).toEqual(only('overnight'))
    expect(timeValue(context, 'tradingday', '', mondayNight)).toBe(Date.UTC(2026, 11, 8))
    expect(flagsOf(context, '2026-12-08T08:59:00Z')).toEqual(only('overnight')) // Tue 03:59 EST
    expect(flagsOf(context, '2026-12-08T09:00:00Z')).toEqual(only('premarket')) // Tue 04:00 EST
  })

  it('closes Friday after 20:00 ET and stays closed through the weekend', () => {
    expect(flagsOf(context, '2026-12-12T00:59:00Z')).toEqual(only('postmarket')) // Fri 19:59 EST
    expect(timeValue(context, 'tradingday', '', Date.parse('2026-12-12T00:59:00Z'))).toBe(
      Date.UTC(2026, 11, 11),
    )
    for (const point of [
      '2026-12-12T01:00:00Z', // Fri 20:00 EST
      '2026-12-12T01:30:00Z', // Fri 20:30 EST
      '2026-12-12T02:00:00Z', // Fri 21:00 EST
      '2026-12-12T15:00:00Z', // Sat 10:00 EST
      '2026-12-13T02:00:00Z', // Sat 21:00 EST
      '2026-12-14T01:59:00Z', // Sun 20:59 EST
    ]) {
      expect(flagsOf(context, point)).toEqual(allClosed)
    }
    expect(flagsOf(context, '2026-12-14T02:00:00Z')).toEqual(only('overnight')) // Sun 21:00 EST
    expect(timeValue(context, 'tradingday', '', Date.parse('2026-12-14T02:00:00Z'))).toBe(
      Date.UTC(2026, 11, 14),
    )
  })

  it('applies closedDates to the owning trading day, including Sunday night', () => {
    // 2026-01-19 周一休市：周日 21:00 属于周一交易日，应休市。
    expect(flagsOf(context, '2026-01-19T02:00:00Z')).toEqual(allClosed) // Sun 21:00 EST
    expect(flagsOf(context, '2026-01-19T06:00:00Z')).toEqual(allClosed) // Mon 01:00 EST
    expect(flagsOf(context, '2026-01-19T15:00:00Z')).toEqual(allClosed) // Mon 10:00 EST
    // 周一 21:00 已开启周二交易日，不受周一休市影响。
    expect(flagsOf(context, '2026-01-20T02:00:00Z')).toEqual(only('overnight'))
    expect(timeValue(context, 'tradingday', '', Date.parse('2026-01-20T02:00:00Z'))).toBe(
      Date.UTC(2026, 0, 20),
    )
  })

  it('keeps early-close specialSessions on regular market only and never overrides overnight', () => {
    expect(flagsOf(context, '2026-11-27T14:30:00Z')).toEqual(only('market')) // Fri 09:30 EST
    expect(flagsOf(context, '2026-11-27T17:59:00Z')).toEqual(only('market')) // Fri 12:59 EST
    expect(flagsOf(context, '2026-11-27T18:00:00Z')).toEqual(allClosed) // Fri 13:00 EST early close
    expect(flagsOf(context, '2026-11-27T02:00:00Z')).toEqual(only('overnight')) // Thu 21:00 EST
    expect(flagsOf(context, '2026-11-27T06:00:00Z')).toEqual(only('overnight')) // Fri 01:00 EST
    expect(timeValue(context, 'tradingday', '', Date.parse('2026-11-27T06:00:00Z'))).toBe(
      Date.UTC(2026, 10, 27),
    )
    // 常规盘早收不裁剪盘后与夜盘自身模板。
    expect(flagsOf(context, '2026-11-27T21:30:00Z')).toEqual(only('postmarket')) // Fri 16:30 EST
    expect(flagsOf(context, '2026-11-28T02:00:00Z')).toEqual(allClosed) // Fri 21:00 EST weekend
  })

  it('handles EDT with the same wall-clock boundaries', () => {
    expect(flagsOf(context, '2026-07-06T01:00:00Z')).toEqual(only('overnight')) // Sun 21:00 EDT
    const sundayOpen = Date.parse('2026-07-06T01:00:00Z')
    expect(timeValue(context, 'tradingday', '', sundayOpen)).toBe(Date.UTC(2026, 6, 6))
    expect(flagsOf(context, '2026-07-06T05:00:00Z')).toEqual(only('overnight')) // Mon 01:00 EDT
    expect(flagsOf(context, '2026-07-06T08:00:00Z')).toEqual(only('premarket')) // Mon 04:00 EDT
    expect(flagsOf(context, '2026-07-06T13:30:00Z')).toEqual(only('market')) // Mon 09:30 EDT
    expect(flagsOf(context, '2026-07-06T20:00:00Z')).toEqual(only('postmarket')) // Mon 16:00 EDT
    expect(flagsOf(context, '2026-07-07T00:30:00Z')).toEqual(allClosed) // Mon 20:30 EDT
    expect(flagsOf(context, '2026-07-07T01:00:00Z')).toEqual(only('overnight')) // Mon 21:00 EDT
    expect(timeValue(context, 'tradingday', '', Date.parse('2026-07-07T01:00:00Z'))).toBe(
      Date.UTC(2026, 6, 7),
    )
  })
})

/** 读取四个会话标记；避免重复写出 timeValue 调用。 */
function flagsOf(
  context: ScriptTimeContext,
  iso: string,
): { market: boolean; premarket: boolean; postmarket: boolean; overnight: boolean } {
  const timestamp = Date.parse(iso)
  return {
    market: timeValue(context, 'market', '', timestamp) === 1,
    premarket: timeValue(context, 'premarket', '', timestamp) === 1,
    postmarket: timeValue(context, 'postmarket', '', timestamp) === 1,
    overnight: timeValue(context, 'overnight', '', timestamp) === 1,
  }
}
