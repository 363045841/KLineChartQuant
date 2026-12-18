/** 低周期完整性和两种执行后端一致性；覆盖缺口、边界、元组及真实随包指标输出。 */
import { readFileSync } from 'node:fs'

import type { Bar, ScriptTimeContext } from '@363045841yyt/klinechart-plot-contracts'

import { timeValue } from '@363045841yyt/klinechart-plot-contracts'

import { beforeAll, describe, expect, it } from 'vitest'

import { BACKENDS } from '../../__tests__/backends.js'

import { requireValues } from '../../__tests__/marketData.js'

import { preloadQuickJS } from '../../__tests__/helpers/quickJSScript.js'

const context: ScriptTimeContext = {
  period: 'D',
  session: {
    timeZone: 'UTC',
    sessions: [{ open: 0, close: 1440 }],
    tradingDays: [0, 1, 2, 3, 4, 5, 6],
  },
}
const day = Date.UTC(2026, 0, 5)
/** 简单行情让成交量总和与绘图坐标可以直接验证。 */
function bar(time: number, volume: number): Bar {
  return { time, open: 10, high: 12, low: 9, close: 11, volume }
}
const RESET_CHANGE = { kind: 'reset', start: 0, revision: 0 } as const

beforeAll(preloadQuickJS)

describe.each(BACKENDS)('$name lower timeframe', ({ prepare }) => {
  it('preserves every intrabar, tuple columns and empty chart slots', () => {
    const script =
      prepare(`defineIndicator({ version: 2, name:'LTF', position:Position.main, onBar(){
      const [t,v] = request.securityLowerTf(syminfo.tickerId,KLinePeriod.Min1,()=>[time,volume] as const);
      plot.Line(v.reduce((sum,value)=>sum+value,0),'volume');
      plot.Line(t.length,'count');
    }});`)
    const main = [bar(day, 30), bar(day + 86400000, 0), bar(day + 172800000, 40)]
    const details = [bar(day, 10), bar(day + 60000, 20), bar(day + 172800000, 40)]
    const output = script.run(
      main,
      {},
      {
        symbol: 'TEST',
        time: context,
        snapshots: [{ id: '0', bars: details, change: RESET_CHANGE }],
      },
    )
    expect(requireValues(output, 'volume')).toEqual([30, 0, 40])
    expect(requireValues(output, 'count')).toEqual([2, 0, 1])
  })

  it.each(['svp', 'pvp'])('runs shipped %s on daily charts through drawings only', (name) => {
    const source = readFileSync(new URL(`../../../scripts/${name}.ts`, import.meta.url), 'utf8')
    const script = prepare(source)
    const details = [bar(day, 10), bar(day + 60000, 20), bar(day + 86400000, 40)]
    const output = script.run(
      [bar(day, 30), bar(day + 86400000, 40)],
      { rowSize: 4, periodUnit: 'day' },
      {
        symbol: 'TEST',
        time: context,
        snapshots: [{ id: '0', bars: details, change: RESET_CHANGE }],
      },
    )
    expect(output.plots).toEqual([])
    const drawings = output.drawings ?? []
    expect(drawings.filter((drawing) => drawing.kind === 'trend-line')).toHaveLength(6)
    expect(
      drawings.some((drawing) => drawing.style.fill === '@token:volumeProfile.valueAreaUp'),
    ).toBe(true)
    expect(drawings.every((drawing) => drawing.xloc === 'bar_time')).toBe(true)
    const repeated = script.run(
      [bar(day, 30), bar(day + 86400000, 40)],
      { rowSize: 4, periodUnit: 'day' },
      {
        symbol: 'TEST',
        time: context,
        snapshots: [{ id: '0', bars: details, change: RESET_CHANGE }],
      },
    )
    expect(repeated).toEqual(output)
    expect(script.run([]).drawings).toEqual([])
  })

  it.each([
    // SVP 是自然日阶段：默认保留 8 期，窗口下限 12 天。
    ['svp', 12 * 1440],
    // PVP 的自动单位在日线以上落到月，声明期按最粗的月估窗口：9 期 × 31 天。
    ['pvp', 9 * 31 * 1440],
  ])('随包 %s 把明细请求限制在保留期数内', (name, expectedLookback) => {
    const source = readFileSync(new URL(`../../../scripts/${name}.ts`, import.meta.url), 'utf8')
    const script = prepare(source)
    const request = script.requests()[0]
    expect(request?.mode).toBe('lower_tf')
    // auto 只声明窗口；显式周期才声明根数，避免把分钟值塞进「根数」字段。
    expect(request?.calcLookbackMinutes).toBe(expectedLookback)
    expect(request?.calcBarsCount).toBeUndefined()
  })

  it('reuses completed volume profiles when only the active period changes', () => {
    const source = readFileSync(new URL('../../../scripts/pvp.ts', import.meta.url), 'utf8')
    const script = prepare(source)
    const details = [
      bar(day, 10),
      bar(day + 60_000, 20),
      bar(day + 86_400_000, 40),
      bar(day + 172_800_000, 60),
    ]
    const bars = [bar(day, 30), bar(day + 86_400_000, 40), bar(day + 172_800_000, 60)]
    const market = {
      symbol: 'TEST',
      time: context,
      snapshots: [{ id: '0', bars: details, change: RESET_CHANGE }],
    }
    const config = { rowSize: 4, periodUnit: 'day' }
    const first = script.output(bars, config, market, undefined, RESET_CHANGE)
    const nextDetails = [...details, bar(day + 172_800_000 + 60_000, 70)]
    const second = script.output(
      bars,
      config,
      {
        ...market,
        snapshots: [
          {
            id: '0',
            bars: nextDetails,
            change: { kind: 'append', start: details.length, revision: 1 },
          },
        ],
      },
      undefined,
      { kind: 'update', start: bars.length - 1, revision: 1 },
    )
    const completed = (output: typeof first) =>
      (output.drawings ?? []).filter(
        (drawing) => drawing.kind === 'rectangle' && drawing.anchors[0]?.time === day,
      )
    expect(completed(first).length).toBeGreaterThan(0)
    expect(second.drawingDelta.reset).toBe(false)
    expect(completed(second)[0]).toBe(completed(first)[0])
    expect(second.drawingDelta.upsert.every((drawing) => drawing.anchors[0]?.time !== day)).toBe(
      true,
    )
    script.dispose()
  })

  it('drops stale active-period drawings when the profile shrinks', () => {
    const source = readFileSync(new URL('../../../scripts/pvp.ts', import.meta.url), 'utf8')
    const script = prepare(source)
    const details = [
      bar(day, 10),
      bar(day + 60_000, 20),
      bar(day + 86_400_000, 40),
      bar(day + 86_400_000 + 60_000, 50),
      bar(day + 172_800_000, 60),
    ]
    const bars = [bar(day, 30), bar(day + 86_400_000, 40), bar(day + 172_800_000, 60)]
    const config = { rowSize: 4, periodUnit: 'day' }
    const market = (items: readonly Bar[]) => ({
      symbol: 'TEST',
      time: context,
      snapshots: [{ id: '0', bars: items, change: RESET_CHANGE }],
    })
    script.run(bars, config, market(details))
    const shrunk = details.map((item, index) =>
      index === details.length - 1 ? { ...item, volume: 0 } : item,
    )
    const updated = script.run(bars, config, market(shrunk))
    const fresh = prepare(source).run(bars, config, market(shrunk))
    expect(updated).toEqual(fresh)
    script.dispose()
  })

  it('rebuilds aligned results when lower timeframe history changes', () => {
    const source = readFileSync(new URL('../../../scripts/pvp.ts', import.meta.url), 'utf8')
    const script = prepare(source)
    const details = [
      bar(day, 10),
      bar(day + 60_000, 20),
      bar(day + 86_400_000, 40),
      bar(day + 172_800_000, 60),
    ]
    const bars = [bar(day, 30), bar(day + 86_400_000, 40), bar(day + 172_800_000, 60)]
    const config = { rowSize: 4, periodUnit: 'day' }
    const market = (items: readonly Bar[]) => ({
      symbol: 'TEST',
      time: context,
      snapshots: [{ id: '0', bars: items, change: RESET_CHANGE }],
    })
    script.run(bars, config, market(details))
    const corrected = details.map((item, index) => (index === 0 ? { ...item, volume: 100 } : item))
    const updated = script.run(bars, config, market(corrected))
    const fresh = prepare(source).run(bars, config, market(corrected))
    expect(updated).toEqual(fresh)
    script.dispose()
  })

  it('preserves profile volume ordering, POC, value-area bounds and parameter changes', () => {
    const script = prepare(
      readFileSync(new URL('../../../scripts/svp.ts', import.meta.url), 'utf8'),
    )
    const details: Bar[] = [
      { time: day, open: 0, low: 0, high: 1, close: 1, volume: 70 },
      { time: day + 60000, open: 2, low: 1, high: 2, close: 1, volume: 30 },
    ]
    const market = {
      symbol: 'TEST',
      time: context,
      snapshots: [{ id: '0', bars: details, change: RESET_CHANGE }],
    }
    const result = script.run([bar(day, 100)], { rowSize: 4 }, market)
    const lines = result.drawings!.filter((drawing) => drawing.kind === 'trend-line')
    expect(lines.map((line) => line.anchors[0]!.price)).toEqual([0.25, 1.5, 0])
    const changed = script.run([bar(day, 100)], { rowSize: 4, showPoc: false }, market)
    expect(changed.drawings!.filter((drawing) => drawing.kind === 'trend-line')).toHaveLength(2)
    expect(() =>
      script.run(
        [bar(day, 100)],
        {},
        { ...market, snapshots: [{ id: '0', bars: [], change: RESET_CHANGE }] },
      ),
    ).toThrow('没有可用的低周期')
  })

  it('rejects higher periods and keeps empty tuple columns when explicitly ignored', () => {
    const source = (
      ignore: boolean,
    ) => `defineIndicator({ version: 2,name:'InvalidLTF',position:Position.main,onBar(){
      const [t,v]=request.securityLowerTf(syminfo.tickerId,KLinePeriod.Weekly,()=>[time,volume] as const,{ignoreInvalidTimeframe:${ignore}});
      plot.Line(t.length+v.length,'count');
    }})`
    const market = {
      symbol: 'TEST',
      time: context,
      snapshots: [{ id: '0', bars: [bar(day, 1)], change: RESET_CHANGE }],
    }
    expect(() => prepare(source(false)).run([bar(day, 1)], {}, market)).toThrow('不能高于主图')
    expect(requireValues(prepare(source(true)).run([bar(day, 1)], {}, market), 'count')).toEqual([
      0,
    ])
  })
})

describe('exchange clock', () => {
  it('honors DST, lunch breaks, holidays and early closing', () => {
    const clock: ScriptTimeContext = {
      period: '60',
      session: {
        timeZone: 'America/New_York',
        sessions: [{ open: 570, close: 960 }],
        tradingDays: [1, 2, 3, 4, 5],
        calendars: [
          {
            year: 2026,
            closedDates: ['2026-01-01'],
            specialSessions: [{ date: '2026-11-27', sessions: [{ open: 570, close: 780 }] }],
          },
        ],
      },
    }
    expect(timeValue(clock, 'market', '', Date.UTC(2026, 0, 5, 14, 30))).toBe(1)
    expect(timeValue(clock, 'market', '', Date.UTC(2026, 6, 6, 13, 30))).toBe(1)
    expect(timeValue(clock, 'market', '', Date.UTC(2026, 0, 1, 15))).toBe(0)
    expect(timeValue(clock, 'market', '', Date.UTC(2026, 10, 27, 19))).toBe(0)
    const cn: ScriptTimeContext = {
      period: '60',
      session: {
        timeZone: 'Asia/Shanghai',
        sessions: [
          { open: 570, close: 690 },
          { open: 780, close: 900 },
        ],
      },
    }
    expect(timeValue(cn, 'market', '', Date.UTC(2026, 0, 5, 4))).toBe(0)
    expect(timeValue(cn, 'close', '60', Date.UTC(2026, 0, 5, 3))).toBe(Date.UTC(2026, 0, 5, 3, 30))
    const overnight: ScriptTimeContext = {
      period: '60',
      session: {
        timeZone: 'UTC',
        sessions: [{ open: 1080, close: 2460 }],
        tradingDays: [0, 1, 2, 3, 4],
      },
    }
    const sunday = Date.UTC(2026, 0, 4, 20)
    const monday = Date.UTC(2026, 0, 5, 8)
    expect(timeValue(overnight, 'tradingday', '', sunday)).toBe(Date.UTC(2026, 0, 5))
    expect(timeValue(overnight, 'open', 'D', sunday)).toBe(
      timeValue(overnight, 'open', 'D', monday),
    )
    expect(timeValue(clock, 'open', 'D', Date.UTC(2026, 0, 5, 15), '0930-1600:23456')).toBe(
      Date.UTC(2026, 0, 5, 14, 30),
    )
  })
})
