/** Fib 三工具共用比例配色表：默认档位与旧 number[] 迁移使用同一套颜色。 */

import {
  DRAWING_LEVEL_COLORS,
  DRAWING_LEVEL_PALETTE,
} from '@/foundation/tokens/index.js'
import { describe, expect, it } from 'vitest'
import { migrateDrawingParams } from '../../index'
import { requireDrawingType } from '../registry'

/** 共用比例表的颜色；测试从令牌取值，不复制十六进制字面量。 */
const FIB_COLORS = new Map<number, string>([
  [0, DRAWING_LEVEL_COLORS.red],
  [0.236, DRAWING_LEVEL_COLORS.purple],
  [0.382, DRAWING_LEVEL_COLORS.orange],
  [0.5, DRAWING_LEVEL_COLORS.amber],
  [0.618, DRAWING_LEVEL_COLORS.green],
  [0.786, DRAWING_LEVEL_COLORS.pink],
  [1, DRAWING_LEVEL_COLORS.unity],
  [1.272, DRAWING_LEVEL_COLORS.teal],
  [1.618, DRAWING_LEVEL_COLORS.blue],
  [2.618, DRAWING_LEVEL_COLORS.aqua],
])

/**
 * 取比例对应的共用颜色。
 *
 * @param ratio Fib 比例
 * @returns 配色表颜色
 */
function colorOf(ratio: number): string | undefined {
  return FIB_COLORS.get(ratio)
}

describe('Fib 共用比例配色表', () => {
  it.each([
    [
      'fib-retracement',
      [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1],
    ],
    [
      'fib-extension',
      [0, 0.382, 0.5, 0.618, 1, 1.272, 1.618, 2.618],
    ],
    ['fib-extension-trend', [0, 0.382, 0.5, 0.618, 1, 1.618, 2.618]],
  ] as const)('%s 默认档位使用共用颜色', (kind, ratios) => {
    const defaults = requireDrawingType(kind).params.defaults()
    const levels = Array.isArray(defaults.levels) ? defaults.levels : []
    expect(levels).toMatchObject(ratios.map((ratio) => ({ ratio, color: colorOf(ratio) })))
  })

  it('旧 number[] 迁移使用同一张比例表', () => {
    const params = migrateDrawingParams('fib-retracement', { levels: [0, 0.5, 0.786] })
    const levels = Array.isArray(params.levels) ? params.levels : []
    expect(levels).toMatchObject([
      { ratio: 0, color: DRAWING_LEVEL_COLORS.red },
      { ratio: 0.5, color: DRAWING_LEVEL_COLORS.amber },
      { ratio: 0.786, color: DRAWING_LEVEL_COLORS.pink },
    ])
  })

  it('旧档位的未知比例回落到调色板', () => {
    const params = migrateDrawingParams('fib-retracement', { levels: [0.4] })
    const levels = Array.isArray(params.levels) ? params.levels : []
    expect(levels).toMatchObject([{ ratio: 0.4, color: DRAWING_LEVEL_PALETTE[0] }])
  })
})
