/** 有效对数判定：范围含非正价格时轴按线性投影，isLogScale 必须同步。 */

import { describe, expect, it } from 'vitest'
import { PriceScale } from '../priceScale'

describe('PriceScale isLogScale', () => {
  it('只在正价格范围的对数轴上返回 true', () => {
    const scale = new PriceScale()
    scale.setScaleType('log')
    expect(scale.isLogScale()).toBe(false)
    scale.setRange({ minPrice: 10, maxPrice: 100 })
    expect(scale.isLogScale()).toBe(true)
    scale.setRange({ minPrice: 0, maxPrice: 100 })
    expect(scale.isLogScale()).toBe(false)
    scale.setScaleType('linear')
    expect(scale.isLogScale()).toBe(false)
  })
})
