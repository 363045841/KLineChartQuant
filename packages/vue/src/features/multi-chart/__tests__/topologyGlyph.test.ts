/** 宫格图标几何测试：图标矩形数量必须与拓扑的窗格数一致。 */
import { MULTI_CHART_TOPOLOGIES, topologyPaneCount } from '@363045841yyt/klinechart-core'
import { describe, expect, it } from 'vitest'
import { topologyGlyphRects } from '../topologyGlyph.js'

describe('topologyGlyphRects', () => {
  it('每个拓扑的图标矩形数量等于窗格数', () => {
    for (const option of MULTI_CHART_TOPOLOGIES) {
      expect(topologyGlyphRects(option.grid), option.id).toHaveLength(
        topologyPaneCount(option.grid),
      )
    }
  })

  it('所有矩形都落在 18×14 图标画布内', () => {
    for (const option of MULTI_CHART_TOPOLOGIES) {
      for (const rect of topologyGlyphRects(option.grid)) {
        expect(rect.x).toBeGreaterThanOrEqual(0)
        expect(rect.y).toBeGreaterThanOrEqual(0)
        expect(rect.x + rect.width).toBeLessThanOrEqual(18)
        expect(rect.y + rect.height).toBeLessThanOrEqual(14)
      }
    }
  })
})
