/** 绘图颜色透明度：CSS 功能色、命名色与 hex 都应规范成画布可消费的格式。 */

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

  it('非法颜色与越界透明度直接报错', () => {
    expect(() => withAlpha('not-a-color', 0.5)).toThrow('Unsupported drawing color: not-a-color')
    expect(() => withAlpha('#000000', 1.1)).toThrow('Alpha must be finite and between 0 and 1: 1.1')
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
