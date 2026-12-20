/** 画线价格文本精度：信息线价差与标注价签跟随品种 priceDecimals，派生读数保持原有位数。 */

import { describe, expect, it } from 'vitest'
import { priceDecimals } from '@/foundation/format/quoteText.js'
import { createLinearProjection, createResolvedDrawing } from '../../__tests__/helpers/drawingTestKit'
import { resolveShapeGeometry } from '../base'
import { requireDrawingType } from '../registry'
import type { DrawingProjection } from '../types'

/** 三档报价精度：EURUSD 5 位、XAUUSD 3 位、股票 2 位。 */
const PRECISION_CASES = [
  {
    name: 'EURUSD 5 位',
    tickSize: 0.00001,
    decimals: 5,
    firstPrice: 1.07754,
    secondPrice: 1.07766,
    priceScale: 1_000_000,
    expectedDelta: '+0.00012',
    expectedPercent: '+0.01%',
    labelPrice: 1.07754,
    expectedLabel: '1.07754',
  },
  {
    name: 'XAUUSD 3 位',
    tickSize: 0.001,
    decimals: 3,
    firstPrice: 2350.123,
    secondPrice: 2350.243,
    priceScale: 1_000,
    expectedDelta: '+0.120',
    expectedPercent: '+0.01%',
    labelPrice: 2350.1234,
    expectedLabel: '2350.123',
  },
  {
    name: '股票 2 位',
    tickSize: 0.01,
    decimals: 2,
    firstPrice: 12.34,
    secondPrice: 12.46,
    priceScale: 1_000,
    expectedDelta: '+0.12',
    expectedPercent: '+0.97%',
    labelPrice: 12.3456,
    expectedLabel: '12.35',
  },
] as const

/** 信息线投影：x = 10·index，纵向把价差放大为 120px，使角度读数稳定为 -45.00°。 */
function infoLineProjection(cases: {
  readonly decimals: number
  readonly firstPrice: number
  readonly priceScale: number
}): DrawingProjection {
  return {
    ...createLinearProjection(),
    priceDecimals: cases.decimals,
    xOf: (index) => index * 10,
    yOf: (price) => 200 - (price - cases.firstPrice) * cases.priceScale,
  }
}

describe.each(PRECISION_CASES)('画线价格文本精度：$name', (cases) => {
  it('priceDecimals 由最小变动价位推导并写入投影', () => {
    expect(priceDecimals(cases.tickSize)).toBe(cases.decimals)
    expect(infoLineProjection(cases).priceDecimals).toBe(cases.decimals)
  })

  it('信息线价差跟随 priceDecimals，百分比/bar 数/角度保持原有规则', () => {
    const geometry = resolveShapeGeometry(
      requireDrawingType('info-line'),
      createResolvedDrawing('info-line', [
        { id: 'a', type: 'point', index: 0, price: cases.firstPrice },
        { id: 'b', type: 'point', index: 12, price: cases.secondPrice },
      ]),
      infoLineProjection(cases),
    )
    expect(geometry?.segments?.[0]?.text).toBe(
      `${cases.expectedDelta} (${cases.expectedPercent})  12 bars  -45.00°`,
    )
  })

  it('价签与价格备注的默认价格文本跟随 priceDecimals', () => {
    for (const kind of ['price-label', 'price-note'] as const) {
      const anchors =
        kind === 'price-label'
          ? [{ id: 'a', type: 'point' as const, index: 0, price: cases.labelPrice }]
          : [
              { id: 'a', type: 'point' as const, index: 0, price: cases.labelPrice },
              { id: 'b', type: 'point' as const, index: 10, price: cases.labelPrice + 1 },
            ]
      const geometry = resolveShapeGeometry(
        requireDrawingType(kind),
        createResolvedDrawing(kind, anchors),
        { ...createLinearProjection(), priceDecimals: cases.decimals },
      )
      expect(geometry?.texts?.map((text) => text.value), kind).toEqual([cases.expectedLabel])
    }
  })
})

describe('画线价格文本精度：符号语义', () => {
  it('负价差保留负号，正角度仍补加号且保持两位小数', () => {
    const stock = PRECISION_CASES[2]
    const geometry = resolveShapeGeometry(
      requireDrawingType('info-line'),
      createResolvedDrawing('info-line', [
        { id: 'a', type: 'point', index: 0, price: stock.secondPrice },
        { id: 'b', type: 'point', index: 12, price: stock.firstPrice },
      ]),
      infoLineProjection({
        decimals: stock.decimals,
        firstPrice: stock.secondPrice,
        priceScale: stock.priceScale,
      }),
    )
    expect(geometry?.segments?.[0]?.text).toBe('-0.12 (-0.96%)  12 bars  +45.00°')
  })
})
