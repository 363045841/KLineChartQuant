/** 足迹响应解析：只保留消费字段，坏响应在边界显式失败。 */
import { describe, expect, it } from 'vitest'
import { KLineChartError } from '@/errors.js'
import { parseFootprintSeries } from '../parseFootprintSeries.js'

/** 合法档位；传 overrides 制造坏字段。 */
function cell(overrides: Record<string, unknown> = {}) {
  return {
    tier: '10',
    price: '100',
    bid: '1',
    ask: '2',
    bidTurnover: '100',
    askTurnover: '200',
    ...overrides,
  }
}

function bar(overrides: Record<string, unknown> = {}) {
  return { timestamp: 1000, from: 1000, to: 2000, cells: [cell()], ...overrides }
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    rowSize: '1',
    volumeUnit: 'baseAsset',
    applied: { from: 1000, to: 2000 },
    bars: [bar()],
    ...overrides,
  }
}

describe('parseFootprintSeries', () => {
  it('keeps only the fields the frontend consumes', () => {
    expect(parseFootprintSeries(payload())).toEqual({
      rowSize: '1',
      bars: [{ timestamp: 1000, cells: [cell()] }],
    })
  })

  it.each([
    ['missing bars', payload({ bars: undefined })],
    ['empty rowSize', payload({ rowSize: '' })],
    ['null bar element', payload({ bars: [null] })],
    ['non-integer tier', payload({ bars: [bar({ cells: [cell({ tier: 'x' })] })] })],
    ['missing bid', payload({ bars: [bar({ cells: [cell({ bid: undefined })] })] })],
    ['string timestamp', payload({ bars: [bar({ timestamp: '1000' })] })],
  ])('rejects %s', (_name, value) => {
    expect(() => parseFootprintSeries(value)).toThrow(KLineChartError)
  })
})
