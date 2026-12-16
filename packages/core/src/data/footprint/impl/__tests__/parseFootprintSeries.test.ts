/** 足迹响应解析只接受契约字段，并在边界显式失败。 */
import { describe, expect, it } from 'vitest'
import { KLineChartError } from '@/errors.js'
import { parseFootprintSeries } from '../parseFootprintSeries.js'

/** 合法档位；overrides 覆盖指定字段。 */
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
  return { timestamp: 1000, cells: [cell()], ...overrides }
}

function payload(overrides: Record<string, unknown> = {}) {
  return {
    bars: [bar()],
    ...overrides,
  }
}

describe('parseFootprintSeries', () => {
  it('fills rowSize from request and keeps only contract fields', () => {
    expect(parseFootprintSeries(payload(), '1')).toEqual({
      rowSize: '1',
      bars: [{ timestamp: 1000, cells: [cell()] }],
    })
  })

  it.each([
    ['missing bars', payload({ bars: undefined })],
    ['empty rowSize', payload()],
    ['null bar element', payload({ bars: [null] })],
    ['non-integer tier', payload({ bars: [bar({ cells: [cell({ tier: 'x' })] })] })],
    ['missing bid', payload({ bars: [bar({ cells: [cell({ bid: undefined })] })] })],
    ['string timestamp', payload({ bars: [bar({ timestamp: '1000' })] })],
  ])('rejects %s', (_name, value) => {
    expect(() => parseFootprintSeries(value, _name === 'empty rowSize' ? '' : '1')).toThrow(
      KLineChartError,
    )
  })
})
