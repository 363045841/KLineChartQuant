/** 能力解释层：三态判定、单页上限与声明校验。 */
import { describe, expect, it } from 'vitest'
import {
  barsLimit,
  instrumentServes,
  readInstrumentCapabilities,
  readSourceCapabilities,
  sourceServes,
  supportedBarPeriods,
  supportsBars,
  supportsLiveBars,
  supportsTimeShare,
  supportsTradingCalendar,
  type CapabilityView,
} from '../capability'
import type {
  InstrumentCapabilities,
  SourceCapabilities,
  SourceCapabilityQuery,
} from '../types'

const source: SourceCapabilities = {
  instrumentTypes: ['stock'],
  bars: { periods: ['D', '60'], adjustments: ['none', 'qfq'], maxBarsPerRequest: 798 },
  aggregations: ['original'],
  timeShare: true,
  timeShareRange: { maxTradingDays: 5 },
  liveBars: true,
  option: { surfaces: ['chain', 'metrics'], underlyings: ['BTC'] },
}

const instrument: InstrumentCapabilities = {
  bars: { periods: ['D'], adjustments: ['none'], maxBarsPerRequest: 500 },
  timeShare: true,
  tradingCalendar: true,
}

/** 判定输入；未显式覆盖的一侧用默认声明。 */
function view(patch: Partial<CapabilityView> = {}): CapabilityView {
  return { source, instrument, ...patch }
}

describe('sourceServes', () => {
  it('reports unknown when the source declares nothing', () => {
    expect(sourceServes({}, { capability: 'bars', period: 'D' })).toBe('unknown')
  })

  it.each<{ name: string; query: SourceCapabilityQuery; expected: 'yes' | 'no' }>([
    {
      name: '声明内的 K 线',
      query: { capability: 'bars', instrumentType: 'stock', period: 'D', adjustment: 'none' },
      expected: 'yes',
    },
    { name: '未声明的周期', query: { capability: 'bars', period: '5' }, expected: 'no' },
    {
      name: '未声明的复权',
      query: { capability: 'bars', period: 'D', adjustment: 'hfq' },
      expected: 'no',
    },
    {
      name: '未声明的品种类型',
      query: { capability: 'bars', instrumentType: 'crypto', period: 'D' },
      expected: 'no',
    },
    {
      name: 'unknown 品种不参与筛选',
      query: { capability: 'bars', instrumentType: 'unknown', period: 'D' },
      expected: 'yes',
    },
    { name: '分时', query: { capability: 'timeShare' }, expected: 'yes' },
    {
      name: '多日分时在范围内',
      query: { capability: 'timeShareRange', days: 5 },
      expected: 'yes',
    },
    {
      name: '多日分时超范围',
      query: { capability: 'timeShareRange', days: 6 },
      expected: 'no',
    },
    {
      name: '已声明的期权读面',
      query: { capability: 'option', surface: 'chain' },
      expected: 'yes',
    },
    {
      name: '未声明的期权读面',
      query: { capability: 'option', surface: 'ivHistory' },
      expected: 'no',
    },
  ])('$name', ({ query, expected }) => {
    expect(sourceServes(view(), query)).toBe(expected)
  })
})

describe('instrumentServes', () => {
  it.each<
    { capability: Parameters<typeof instrumentServes>[1]; expected: boolean }
  >([
    { capability: 'bars', expected: true },
    { capability: 'timeShare', expected: true },
    { capability: 'timeShareRange', expected: false },
  ])('$capability -> $expected', ({ capability, expected }) => {
    expect(instrumentServes(view(), capability)).toBe(expected)
  })

  it('rejects a request when the instrument declares nothing', () => {
    expect(instrumentServes({ instrument: {} }, 'bars')).toBe(false)
  })
})

describe('supportsBars', () => {
  it.each<{ name: string; period: 'D' | '60' | '1'; adjustment: 'none' | 'qfq'; expected: boolean }>([
    { name: '声明内的周期与复权', period: 'D', adjustment: 'none', expected: true },
    { name: '未声明的周期', period: '1', adjustment: 'none', expected: false },
    { name: '未声明的复权', period: 'D', adjustment: 'qfq', expected: false },
  ])('$name', ({ period, adjustment, expected }) => {
    expect(supportsBars({ instrument }, period, adjustment)).toBe(expected)
  })

  it('品种没有声明 K 线时一律不支持', () => {
    expect(supportsBars({ instrument: {} }, 'D', 'none')).toBe(false)
  })
})

describe('barsLimit', () => {
  it.each<{ name: string; input: CapabilityView; expected: number | undefined }>([
    { name: '取两级声明的较严值', input: view(), expected: 500 },
    {
      name: '只有源级声明',
      input: { source },
      expected: 798,
    },
    {
      name: '只有品种级声明',
      input: { instrument },
      expected: 500,
    },
    { name: '都没有声明', input: {}, expected: undefined },
  ])('$name', ({ input, expected }) => {
    expect(barsLimit(input)).toBe(expected)
  })
})

describe('展示类判定', () => {
  it('交易日历只认品种声明', () => {
    expect(supportsTradingCalendar(view())).toBe(true)
    expect(supportsTradingCalendar({ source })).toBe(false)
    expect(
      supportsTradingCalendar({
        source,
        instrument: { ...instrument, tradingCalendar: false },
      }),
    ).toBe(false)
  })

  it('实时与分时来自源级声明', () => {
    expect(supportsLiveBars(view())).toBe(true)
    expect(supportsTimeShare(view())).toBe(true)
    expect(supportsLiveBars({})).toBe(false)
    expect(supportsTimeShare({ source: { instrumentTypes: ['stock'] } })).toBe(false)
  })
})

describe('supportedBarPeriods', () => {
  it('源级与品种级声明取交集，复权不支持时为空', () => {
    expect(supportedBarPeriods(view(), 'none')).toEqual(['D'])
    expect(supportedBarPeriods(view(), 'qfq')).toEqual([])
  })

  it('源级没有声明时按品种声明返回', () => {
    expect(supportedBarPeriods({ instrument }, 'none')).toEqual(['D'])
  })

  it('省略复权时只按周期声明取交集', () => {
    expect(supportedBarPeriods(view(), undefined)).toEqual(['D'])
  })

  it('品种没有 K 线能力时为空', () => {
    expect(supportedBarPeriods({ source, instrument: {} }, 'none')).toEqual([])
  })
})

describe('声明校验', () => {
  const validSource = {
    instrumentTypes: ['stock'],
    aggregations: ['original'],
    liveBars: false,
    timeShare: false,
  }
  it.each<{ name: string; value: unknown }>([
    { name: '旧方言 assetClasses', value: { assetClasses: ['stock'] } },
    { name: '缺少 instrumentTypes', value: { aggregations: ['original'], liveBars: false, timeShare: false } },
    { name: '缺少 aggregations', value: { ...validSource, aggregations: [] } },
    { name: 'liveBars 不是布尔值', value: { ...validSource, liveBars: 'yes' } },
    { name: 'timeShare 不是布尔值', value: { ...validSource, timeShare: 1 } },
    { name: 'bars 缺少 periods', value: { ...validSource, bars: { adjustments: ['none'] } } },
    {
      name: 'maxBarsPerRequest 不是有限数',
      value: {
        ...validSource,
        bars: { periods: ['D'], adjustments: ['none'], maxBarsPerRequest: Number.NaN },
      },
    },
    {
      name: 'footprint 缺少 live',
      value: { ...validSource, footprint: { history: true } },
    },
  ])('源级声明丢弃：$name', ({ value }) => {
    expect(readSourceCapabilities(value)).toBeUndefined()
  })

  it('保留符合协议的源级声明', () => {
    expect(readSourceCapabilities(source)).toBe(source)
  })

  it.each<{ name: string; value: unknown }>([
    { name: '标量', value: 1 },
    { name: '数组', value: [] },
    {
      name: 'bars 缺少 adjustments',
      value: { bars: { periods: ['D'] }, tradingCalendar: true, timeShare: true },
    },
    {
      name: '缺少 tradingCalendar',
      value: { bars: { periods: ['D'], adjustments: ['none'] }, timeShare: true },
    },
    {
      name: '缺少 timeShare',
      value: { bars: { periods: ['D'], adjustments: ['none'] }, tradingCalendar: true },
    },
  ])('品种级声明丢弃：$name', ({ value }) => {
    expect(readInstrumentCapabilities(value)).toBeUndefined()
  })

  it('保留符合协议的品种级声明', () => {
    expect(readInstrumentCapabilities(instrument)).toBe(instrument)
  })
})
