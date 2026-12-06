/** 价格空间换算：对数空间只接受正价格，非正价格归一为 NaN 而不是 -Infinity。 */

import { describe, expect, it } from 'vitest'
import { ScaleType } from '@/foundation/types/scaleType.js'
import { fromPriceSpace, priceSpaceOf, toPriceSpace } from '../impl/priceSpace.js'

describe('toPriceSpace', () => {
  it('线性空间原样返回价格，0 与负价都是合法价格', () => {
    expect(toPriceSpace(0, 'price')).toBe(0)
    expect(toPriceSpace(-5, 'price')).toBe(-5)
  })

  it('对数空间返回自然对数', () => {
    expect(toPriceSpace(Math.E, 'log')).toBeCloseTo(1, 12)
    expect(toPriceSpace(100, 'log')).toBeCloseTo(Math.log(100), 12)
  })

  it.each([0, -1, -100])('对数空间下非正价格（%d）返回 NaN', (value) => {
    expect(toPriceSpace(value, 'log')).toBeNaN()
  })
})

describe('fromPriceSpace', () => {
  it('对数空间做指数还原，NaN 保持 NaN', () => {
    expect(fromPriceSpace(Math.log(42), 'log')).toBeCloseTo(42, 12)
    expect(fromPriceSpace(Number.NaN, 'log')).toBeNaN()
  })
})

describe('priceSpaceOf', () => {
  it('只有对数轴映射到 log，其余刻度按价格本身运算', () => {
    expect(priceSpaceOf(ScaleType.Log)).toBe('log')
    expect(priceSpaceOf(ScaleType.Linear)).toBe('price')
    expect(priceSpaceOf(ScaleType.Percent)).toBe('price')
  })
})
