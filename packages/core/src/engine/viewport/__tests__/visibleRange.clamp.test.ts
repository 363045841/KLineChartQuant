/** 可见槽位范围与平移意图边界：导航只经领域命令写入。 */
import { describe, expect, it } from 'vitest'

import { createViewportFixture } from './helpers/viewportFixture'

describe('viewportState visibleRange', () => {
  it('左加载缓冲只扩展原始窗口，可见范围从 0 开始', () => {
    const viewport = createViewportFixture({ dataLength: 20 })
    viewport.commands.panTo(0)
    const raw = viewport.readonly.rawVisibleRange()
    expect(raw).not.toBeNull()
    expect(raw!.start).toBeLessThan(0)
    expect(viewport.readonly.visibleRange()).toEqual({ start: 0, end: raw!.end })
    expect(viewport.readonly.viewportState()?.visibleFrom).toBe(0)
  })

  it('向右越界被夹到末尾，并保留末尾缓存 K 线', () => {
    const viewport = createViewportFixture({ dataLength: 10, width: 400 })
    viewport.commands.panTo(1_000)
    const raw = viewport.readonly.rawVisibleRange()
    const view = viewport.readonly.viewSnapshot()
    expect(raw!.start).toBeLessThanOrEqual(8)
    expect(raw!.end).toBeGreaterThan(10)
    expect(viewport.readonly.scroll()).toBe(view!.scrollBounds.max)
  })

  it('分时视图不横向平移，窗口覆盖全部数据', () => {
    const viewport = createViewportFixture({ dataLength: 240, period: 'timeshare', width: 900 })
    expect(viewport.commands.panTo(200)).toBe(false)
    expect(viewport.readonly.rawVisibleRange()).toEqual({ start: -1, end: 240 })
    expect(viewport.readonly.visibleRange()).toEqual({ start: 0, end: 240 })
  })

  it('重复平移不写状态，越界请求仍夹到同一目标', () => {
    const viewport = createViewportFixture({ dataLength: 10, width: 400 })
    viewport.commands.setSlots(0, 3)
    expect(viewport.commands.panTo(1_000)).toBe(true)
    expect(viewport.commands.panTo(1_000)).toBe(false)
    expect(viewport.commands.panTo(Number.NaN)).toBe(false)
  })
})
