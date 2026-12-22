/** 唯一颜色值解析器：token、脚本别名与 CSS 颜色在边界统一成规范值。 */
import { describe, expect, it } from 'vitest'
import { normalizeColorValue, parseAlphaColor, parseColorValue } from '../colorValue.js'

describe('normalizeColorValue', () => {
  it.each([
    ['#2962ff', '#2962ff'],
    ['#ABC', '#aabbcc'],
    ['#abcd', '#aabbccdd'],
    ['#2962ff80', '#2962ff80'],
    ['rgb(0, 0, 0)', '#000000'],
    ['rgb(41, 98, 255)', '#2962ff'],
    ['rgba(41, 98, 255, 0.4)', '#2962ff66'],
    ['rgb(0 0 0 / 50%)', '#00000080'],
    ['rgb(100%, 0%, 0%)', '#ff0000'],
    ['black', '#000000'],
    ['Red', '#ff0000'],
    ['transparent', '#00000000'],
    ['hsl(0, 100%, 50%)', '#ff0000'],
    ['hsl(120 100% 25% / 75%)', '#008000bf'],
    ['@red', '@red'],
    ['@red80', '@red80'],
    ['@token:ui.muted', '@token:ui.muted'],
    ['  @token:foreground  ', '@token:foreground'],
  ])('%s 规范化为 %s', (input, expected) => {
    expect(normalizeColorValue(input)).toBe(expected)
  })

  it.each(['', 'not-a-color', 'rgb(0, 0)', 'hsl(0 100%)', '@unknown', '@token:', '@token:bad path'])(
    '%s 直接拒绝',
    (input) => {
      expect(() => normalizeColorValue(input)).toThrow(TypeError)
    },
  )
})

describe('parseColorValue / parseAlphaColor', () => {
  it.each([
    ['@token:ui.muted', { kind: 'token', path: 'ui.muted' }],
    ['@red80', { kind: 'alias', alias: 'red', alpha: '80' }],
    ['#000000', { kind: 'literal', literal: { base: '#000000', alpha: 1 } }],
    ['transparent', { kind: 'literal', literal: { base: '#000000', alpha: 0 } }],
  ] as const)('%s 返回结构化解析结果', (input, expected) => {
    expect(parseColorValue(input)).toEqual(expected)
  })

  it('token 必须先解析成具体色值再做透明度合成', () => {
    expect(() => parseAlphaColor('@token:foreground')).toThrow(TypeError)
    expect(parseAlphaColor('@red80')).toEqual({ base: '@red', alpha: 128 / 255 })
  })
})
