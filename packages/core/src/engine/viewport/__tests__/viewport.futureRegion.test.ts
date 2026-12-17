/** 槽位边界：越界滚动只会夹取派生几何，固定视图不接受平移。 */
import { describe, expect, it } from 'vitest'

import { createViewportFixture } from './helpers/viewportFixture'

describe('K 线槽位边界', () => {
  it.each([1, 2])('DPR=%s 下极端平移不会离开边界，且至少露出两根 K 线', (dpr) => {
    const viewport = createViewportFixture({ dataLength: 10, width: 613, height: 400, dpr })
    for (const target of [-10_000, 10_000, -20_000, 20_000, 0]) {
      viewport.commands.panTo(target)
      const view = viewport.readonly.viewSnapshot()
      expect(view).not.toBeNull()
      const snapshot = view!
      expect(viewport.readonly.viewport()?.scrollLeft).toBe(snapshot.scroll)
      expect(viewport.readonly.domScroll()).toBeGreaterThanOrEqual(0)
      expect(snapshot.scroll).toBeGreaterThanOrEqual(-613)
      expect(snapshot.scroll + 613).toBeLessThanOrEqual(snapshot.seriesWidth + 613)
      const visible = snapshot.positions.filter((left, index) => {
        const dataIndex = snapshot.range.start + index
        return (
          dataIndex < 10 &&
          left >= snapshot.scroll - 1e-9 &&
          left + snapshot.kWidthPx / dpr - 1 / dpr <= snapshot.scroll + 613 + 1e-9
        )
      })
      expect(visible.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('分时视图固定窗口，任何平移意图都不会改变导航', () => {
    const viewport = createViewportFixture({ dataLength: 240, period: 'timeshare', width: 900 })
    const before = viewport.readonly.navigation()
    expect(viewport.commands.panTo(500)).toBe(false)
    expect(viewport.readonly.navigation()).toBe(before)
    expect(viewport.readonly.scroll()).toBe(0)
    expect(viewport.readonly.contentWidth()).toBe(viewport.readonly.plotWidth())
    expect(viewport.readonly.viewSnapshot()?.capabilities.allowPan).toBe(false)
  })
})
