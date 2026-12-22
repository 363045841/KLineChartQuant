/** 绘图颜色透明度：统一颜色解析器保证 CSS 功能色、命名色与 hex 都规范成画布可消费的格式。 */
import { describe, expect, it } from 'vitest'
import { multiplyAlpha, withAlpha } from '../colorAlpha.js'

describe('withAlpha', () => {
  it.each([
    ['#2962ff', '#2962ff0f'],
    ['#abc', '#aabbcc0f'],
    ['#abcd', '#aabbcc0f'],
    ['#2962ff80', '#2962ff0f'],
    ['@red', '@red0f'],
    ['@red80', '@red0f'],
    ['rgb(0, 0, 0)', '#0000000f'],
    ['rgb(41, 98, 255)', '#2962ff0f'],
    ['rgba(41, 98, 255, 0.4)', '#2962ff0f'],
    ['rgb(0 0 0 / 50%)', '#0000000f'],
    ['rgb(100%, 0%, 0%)', '#ff00000f'],
    ['black', '#0000000f'],
    ['Red', '#ff00000f'],
    ['transparent', '#0000000f'],
    ['hsl(0, 100%, 50%)', '#ff00000f'],
    ['hsl(120 100% 25% / 75%)', '#0080000f'],
  ])('%s 支持 0.06 透明度', (color, expected) => {
    expect(withAlpha(color, 0.06)).toBe(expected)
  })

  it.each([
    ['not-a-color', 0.5, 'Unsupported color value: not-a-color'],
    ['#000000', 1.1, 'Alpha must be finite and between 0 and 1: 1.1'],
  ])('%s 非法时直接报错', (color, alpha, message) => {
    expect(() => withAlpha(color, alpha)).toThrow(message)
  })
})

describe('multiplyAlpha', () => {
  it.each([
    ['#2962ff80', 0.5, '#2962ff40'],
    ['@red80', 0.5, '@red40'],
    ['rgba(255, 0, 0, 0.5)', 0.5, '#ff000040'],
    ['black', 0.5, '#00000080'],
    ['rgb(0 0 0 / 25%)', 0.5, '#00000020'],
  ])('%s 按系数 %s 缩放已有 alpha', (color, factor, expected) => {
    expect(multiplyAlpha(color, factor)).toBe(expected)
  })
})
