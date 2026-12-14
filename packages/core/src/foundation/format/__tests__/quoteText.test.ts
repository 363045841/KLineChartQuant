/**
 * 行情文本格式化：价格精度跟随品种最小变动价位，缺省两位。
 */
import { describe, expect, it } from 'vitest'
import { formatPriceText, formatSignedText, priceDecimals } from '../quoteText.js'

describe('priceDecimals', () => {
  it.each([
    [1e-5, 5],
    [0.001, 3],
    [0.01, 2],
    [0.1, 1],
    [1, 0],
    [1e-8, 8],
    [1e-12, 8],
    [undefined, 2],
    [0, 2],
    [Number.NaN, 2],
  ])('%s → %i 位', (tickSize, expected) => {
    expect(priceDecimals(tickSize as number | undefined)).toBe(expected)
  })
})

describe('formatPriceText', () => {
  it('缺省两位', () => {
    expect(formatPriceText(1.07549)).toBe('1.08')
  })

  it('按品种精度保留全部有效位', () => {
    expect(formatPriceText(1.07549, 5)).toBe('1.07549')
  })
})

describe('formatSignedText', () => {
  it('价格差按品种精度并补正号', () => {
    expect(formatSignedText(0.00012, 5)).toBe('+0.00012')
    expect(formatSignedText(-0.00012, 5)).toBe('-0.00012')
  })

  it('缺省两位', () => {
    expect(formatSignedText(2)).toBe('+2.00')
  })
})
