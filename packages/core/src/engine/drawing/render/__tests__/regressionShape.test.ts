/** 回归通道：锚点只框时间范围，手柄落在拟合中线端点，价格范围取拟合带。 */

import { drawingAnchorPrice } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { DrawingTypeRegistry, registerBuiltinDrawingTypes } from '../../shape/registry'
import type { DrawingComputeContext, ResolvedDrawingObject } from '../../types'

const registry = new DrawingTypeRegistry()
registerBuiltinDrawingTypes(registry)

/** 10 根线性上涨的 K 线，便于手算拟合结果。 */
const DATA = Array.from({ length: 10 }, (_, index) => ({
  timestamp: 1_000 + index * 1_000,
  open: 100 + index * 10,
  high: 101 + index * 10,
  low: 99 + index * 10,
  close: 100 + index * 10,
  volume: 1,
}))

function context(): DrawingComputeContext {
  return {
    pane: { id: 'main', top: 0, height: 400 } as DrawingComputeContext['pane'],
    visibleData: DATA,
    seriesData: DATA,
    range: { start: 0, end: DATA.length },
    kLinePositions: [],
    kLineCenters: [],
    kWidth: 8,
    kGap: 2,
    dpr: 1,
    paneWidth: 800,
    viewport: { scrollLeft: 0, plotWidth: 800, plotHeight: 400 },
    toScreen: (anchor) => ({ x: anchor.index * 20, y: 400 - drawingAnchorPrice(anchor) }),
  }
}

const REGRESSION: ResolvedDrawingObject = {
  id: 'regression',
  kind: 'regression-channel',
  paneId: 'main',
  visible: true,
  anchors: [
    { id: 'a', type: 'point', index: 0, time: 1_000, price: 130 },
    { id: 'b', type: 'point', index: 9, time: 10_000, price: 90 },
  ],
  params: { sigma: 2 },
  style: { stroke: '#2962ff' },
}

describe('regression channel shape', () => {
  it('手柄落在拟合中线端点，而不是原始锚点', () => {
    const geometry = registry.compute(REGRESSION, context())
    expect(geometry?.handles).toHaveLength(2)
    const [left, right] = geometry!.handles!
    // 线性上涨 close 100..190：中轨两端分别是 100 与 190。
    expect(left).toMatchObject({ anchorIndex: 0, point: { x: 0, y: 300 } })
    expect(right).toMatchObject({ anchorIndex: 1, point: { x: 180, y: 210 } })
  })

  it('价格范围取拟合带，不取原始锚点价格', () => {
    const geometry = registry.compute(REGRESSION, context())
    expect(geometry?.priceRange).toBeDefined()
    expect(geometry!.priceRange!.min).toBeLessThanOrEqual(100)
    expect(geometry!.priceRange!.max).toBeGreaterThanOrEqual(190)
    // 原始锚点价格是 130/90，不应进入范围。
    expect(geometry!.priceRange!.min).not.toBe(90)
    expect(geometry!.priceRange!.max).not.toBe(130)
  })

  it('锚点槽位只放开时间轴', () => {
    const schema = registry.get('regression-channel')!.anchorSchema()
    expect(schema.slots.map((slot) => slot.free)).toEqual(['x', 'x'])
  })
})
