/** Fib 三工具共用比例配色表：默认梯子与旧 number[] 迁移使用同一套规则。 */

import { DRAWING_LEVEL_COLORS, DRAWING_LEVEL_PALETTE } from '@/foundation/tokens/index.js'
import { describe, expect, it } from 'vitest'
import { migrateDrawingParams } from '../../index'
import { requireDrawingType } from '../registry'

/** 取一个种类默认档位的比例与颜色。 */
function defaultLevels(kind: 'fib-retracement' | 'fib-extension' | 'fib-extension-trend') {
  const defaults = requireDrawingType(kind).params.defaults()
  return Array.isArray(defaults.levels) ? defaults.levels : []
}

/** 取一个种类默认启用档位的比例。 */
function enabledRatios(kind: 'fib-retracement' | 'fib-extension' | 'fib-extension-trend') {
  return defaultLevels(kind)
    .filter((level) => level.enabled)
    .map((level) => level.ratio)
}

/** 取比例对应的默认颜色；不存在时返回 undefined。 */
function colorOf(kind: 'fib-retracement' | 'fib-extension' | 'fib-extension-trend', ratio: number) {
  return defaultLevels(kind).find((level) => level.ratio === ratio)?.color
}

describe('Fib 共用比例配色表', () => {
  it('回撤默认保留完整梯子，只启用经典比例', () => {
    expect(enabledRatios('fib-retracement')).toEqual([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1])
    expect(defaultLevels('fib-retracement')).toHaveLength(24)
    expect(colorOf('fib-retracement', 0)).toBe(DRAWING_LEVEL_COLORS.anchor)
    expect(colorOf('fib-retracement', 0.5)).toBe(DRAWING_LEVEL_COLORS.green)
    expect(colorOf('fib-retracement', 0.618)).toBe(DRAWING_LEVEL_COLORS.teal)
    expect(colorOf('fib-retracement', 1.618)).toBe(DRAWING_LEVEL_COLORS.red)
  })

  it('扩展使用投射梯子，最外一档单独取紫色', () => {
    expect(enabledRatios('fib-extension')).toEqual([
      0, 0.382, 0.618, 1, 1.272, 1.618, 2.618,
    ])
    expect(defaultLevels('fib-extension')).toHaveLength(19)
    expect(colorOf('fib-extension', 2.618)).toBe(DRAWING_LEVEL_COLORS.purple)
  })

  it('趋势扩展保持独立子集，并全部启用', () => {
    expect(enabledRatios('fib-extension-trend')).toEqual([0, 0.382, 0.5, 0.618, 1, 1.618, 2.618])
    expect(defaultLevels('fib-extension-trend')).toHaveLength(7)
    expect(defaultLevels('fib-extension-trend').every((level) => level.enabled)).toBe(true)
  })

  it('旧 number[] 迁移使用同一张比例表，并补成旧方向', () => {
    const params = migrateDrawingParams('fib-retracement', { levels: [0, 0.5, 0.786] })
    const levels = Array.isArray(params.levels) ? params.levels : []
    expect(levels).toMatchObject([
      { ratio: 0, color: DRAWING_LEVEL_COLORS.anchor },
      { ratio: 0.5, color: DRAWING_LEVEL_COLORS.green },
      { ratio: 0.786, color: DRAWING_LEVEL_COLORS.blue },
    ])
    expect(params.reverse).toBe(true)
  })

  it('旧档位的未知比例回落到调色板', () => {
    const params = migrateDrawingParams('fib-retracement', { levels: [0.4] })
    const levels = Array.isArray(params.levels) ? params.levels : []
    expect(levels).toMatchObject([{ ratio: 0.4, color: DRAWING_LEVEL_PALETTE[0] }])
  })
})
