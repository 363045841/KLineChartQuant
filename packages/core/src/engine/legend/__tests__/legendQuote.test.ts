/**
 * 图例读数：涨跌额跟随品种精度，涨跌幅始终保持两位百分比。
 */
import { describe, expect, it } from 'vitest'
import { formatLegendChange } from '../impl/legendQuote.js'

describe('formatLegendChange', () => {
  it('涨跌额按品种精度、涨跌幅两位', () => {
    const texts = formatLegendChange({ amount: 0.00012, percent: 1.2345, color: '#0f0' }, 5)
    expect(texts.map((item) => item.text)).toEqual(['+0.00012', '(+1.23%)'])
  })

  it('缺省两位', () => {
    const texts = formatLegendChange({ amount: 2, percent: 20, color: '#0f0' })
    expect(texts.map((item) => item.text)).toEqual(['+2.00', '(+20.00%)'])
  })
})
