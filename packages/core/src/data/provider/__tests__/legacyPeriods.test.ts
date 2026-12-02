/**
 * 旧周期值迁移：读取旧记录时换成 TV/Pine 写法，没有旧值时保持引用不变。
 */
import { describe, expect, it } from 'vitest'
import type { InstrumentDescriptor } from '../types.js'
import {
  migrateLegacyInstrument,
  migrateLegacyPeriod,
  migrateLegacySymbolSpec,
} from '../legacyPeriods.js'

/** 旧版本落盘的品种描述，能力数组里是描述性周期名。 */
function legacyInstrument(): InstrumentDescriptor {
  return JSON.parse(`{
    "id": "binance:spot:BTCUSDT",
    "source": "binance",
    "symbol": "BTCUSDT",
    "name": "BTC / USDT",
    "instrumentType": "crypto",
    "exchange": "BINANCE",
    "capabilities": {
      "bars": { "periods": ["1min", "daily", "weekly"], "adjustments": ["none"] }
    }
  }`)
}

describe('legacy period migration', () => {
  it.each([
    ['1min', '1'],
    ['5min', '5'],
    ['15min', '15'],
    ['30min', '30'],
    ['60min', '60'],
    ['4h', '240'],
    ['daily', 'D'],
    ['weekly', 'W'],
    ['monthly', 'M'],
    ['quarterly', '3M'],
    ['yearly', '12M'],
  ])('迁移周期值 %s → %s', (legacy, next) => {
    expect(migrateLegacyPeriod(legacy)).toBe(next)
  })

  it('未知值原样返回', () => {
    expect(migrateLegacyPeriod('D')).toBe('D')
    expect(migrateLegacyPeriod('unknown')).toBe('unknown')
  })

  it('迁移品种能力里的周期数组', () => {
    const instrument = migrateLegacyInstrument(legacyInstrument())
    expect(instrument.capabilities.bars?.periods).toEqual(['1', 'D', 'W'])
    expect(migrateLegacyInstrument(instrument)).toBe(instrument)
  })

  it('迁移序列选择的周期与品种能力', () => {
    const spec = { instrument: legacyInstrument(), period: 'daily', adjust: 'none' }
    const migrated = migrateLegacySymbolSpec(spec)
    expect(migrated.period).toBe('D')
    expect(migrated.instrument.capabilities.bars?.periods).toEqual(['1', 'D', 'W'])
    expect(migrateLegacySymbolSpec(migrated)).toBe(migrated)
  })
})
