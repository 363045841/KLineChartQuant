import { describe, expect, it } from 'vitest'
import { HK_MARKET_SESSION, KR_MARKET_SESSION } from '@/foundation/utils/sessionTimeLabels'
import { FOREX_MARKET_SESSION } from '../forexMarketSession'
import { MarketSessionRegistry } from '../marketSessionRegistry'


describe('MarketSessionRegistry', () => {
  it('provides built-in market sessions per instance', () => {
    const registry = new MarketSessionRegistry()

    expect(registry.getRequired('HK')).toEqual(HK_MARKET_SESSION)
    expect(registry.getRequired('KR')).toEqual(KR_MARKET_SESSION)
  })

  it('provides the MT5 connector session (24/5 forex calendar) as builtin', () => {
    const registry = new MarketSessionRegistry()

    expect(registry.getRequired('MT5')).toEqual(FOREX_MARKET_SESSION)
  })

  it('throws for an unknown market without falling back', () => {
    const registry = new MarketSessionRegistry()

    expect(() => registry.getRequired('UNKNOWN')).toThrow(
      'Market session is not registered: UNKNOWN',
    )
  })

  it('keeps overrides isolated between chart instances', () => {
    const first = new MarketSessionRegistry()
    const second = new MarketSessionRegistry()
    const custom = {
      timeZone: 'Asia/Hong_Kong',
      sessions: [{ open: 10 * 60, close: 12 * 60 }],
      slotMinutes: 1,
    }

    first.register('HK', custom)

    expect(first.getRequired('HK')).toEqual(custom)
    expect(second.getRequired('HK')).toEqual(HK_MARKET_SESSION)
  })

  it('rejects blank market ids and invalid sessions', () => {
    const registry = new MarketSessionRegistry()

    expect(() => registry.register('  ', HK_MARKET_SESSION)).toThrow('Market id is required')
    expect(() =>
      registry.register('BROKEN', {
        timeZone: '',
        sessions: [],
      }),
    ).toThrow('Invalid market session: BROKEN')
  })

  it.each(['24:00', '12:60', 'abc'])('rejects invalid day boundary %s', (time) => {
    const registry = new MarketSessionRegistry()

    expect(() =>
      registry.register('BROKEN', {
        timeZone: 'Asia/Shanghai',
        sessions: [{ open: 0, close: 60 }],
        dayBoundary: { time, zone: 'Asia/Shanghai' },
      }),
    ).toThrow('Invalid market session: BROKEN')
  })

  it('registers the US 23/5 day boundary and venue overnight windows without changing regular hours', () => {
    const registry = new MarketSessionRegistry()
    const us = registry.getRequired('US')

    expect(us.dayBoundary).toEqual({ time: '21:00', zone: 'America/New_York' })
    expect(us.sessions).toEqual([{ open: 570, close: 960 }])
    expect(us.tradingDays).toEqual([1, 2, 3, 4, 5])
    expect(us.extendedSessions?.NASDAQ.overnight).toEqual([{ open: 1260, close: 1680 }])
    expect(us.extendedSessions?.NYSE_ARCA.overnight).toEqual([{ open: 1260, close: 1680 }])
    expect(us.extendedSessions?.NYSE_AMERICAN.overnight).toBeUndefined()
  })

  it('registers the futures venues with their night-session day start', () => {
    const registry = new MarketSessionRegistry()

    for (const venue of ['SHFE', 'INE', 'DCE', 'CZCE', 'GFEX']) {
      expect(registry.getRequired(venue).dayBoundary).toEqual({
        time: '20:00',
        zone: 'Asia/Shanghai',
      })
    }
    // 中金所没有夜盘，交易日按自然日划分。
    expect(registry.getRequired('CFFEX').dayBoundary).toEqual({
      time: '00:00',
      zone: 'Asia/Shanghai',
    })
  })
})
