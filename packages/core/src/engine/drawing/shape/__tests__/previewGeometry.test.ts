/** 几何入口的未完整状态：锚点不足时统一画已落锚点折线，完整后才交给形状。 */

import { describe, expect, it } from 'vitest'
import {
  createLinearProjection,
  createResolvedDrawing,
} from '../../__tests__/helpers/drawingTestKit'
import type { DrawingKind, ResolvedDrawingAnchor } from '../../types'
import { DrawingTypeRegistry, registerBuiltinDrawingTypes } from '../registry'

const registry = new DrawingTypeRegistry()
registerBuiltinDrawingTypes(registry)

const projection = createLinearProjection()

/** 构造锚点按索引均匀铺开的已解析图元。 */
function drawing(kind: DrawingKind, count: number) {
  const anchors: ResolvedDrawingAnchor[] = Array.from({ length: count }, (_, index) => ({
    id: `a${index}`,
    type: 'point' as const,
    index,
    time: index * 1_000,
    price: 100 + index * 5,
  }))
  return createResolvedDrawing(kind, anchors)
}

/** 统计几何入口产出的线段原语数。 */
function lineCount(kind: DrawingKind, count: number): number {
  const geometry = registry.compute(drawing(kind, count), projection)
  return (geometry?.primitives ?? []).filter((primitive) => primitive.kind === 'line').length
}

describe('incomplete drawing geometry', () => {
  it.each([
    ['triangle', 2],
    ['arc', 2],
    ['curve', 2],
    ['rotatedrect', 2],
    ['parallel-channel', 2],
    ['flat-line', 2],
    ['disjoint-channel', 2],
    ['fib-extension-trend', 2],
    ['elliott-impulse', 3],
    ['xabcd', 4],
  ] as const)('%s 在 %i 个锚点时画出已落锚点折线', (kind, count) => {
    expect(lineCount(kind, count)).toBe(count - 1)
  })

  it('锚点齐了以后交回形状几何，不再走折线', () => {
    const geometry = registry.compute(drawing('triangle', 3), projection)
    const kinds = new Set((geometry?.primitives ?? []).map((primitive) => primitive.kind))
    expect(kinds.has('line')).toBe(false)
    expect(kinds.has('polyline') || kinds.has('area')).toBe(true)
  })
})
