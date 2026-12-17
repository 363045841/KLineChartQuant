/** 视口状态不变量：几何测量与数据历史事件只做各自语义转换，不互相伪造。 */
import { describe, expect, it } from 'vitest'
import { slotNavigation } from '../../viewport/__tests__/helpers/navigation'
import { createViewportFixture } from '../../viewport/__tests__/helpers/viewportFixture'

describe('viewport state invariants', () => {
  it('shifts only slot navigation when history is prepended', () => {
    const viewport = createViewportFixture({ dataLength: 100 })
    viewport.commands.setSlots(30, 4)
    const before = slotNavigation(viewport.readonly.navigation()).slot

    expect(viewport.commands.historyPrepended(25)).toBe(true)
    expect(slotNavigation(viewport.readonly.navigation()).slot).toBe(before + 25)
  })

  it.each([
    [
      'time',
      (viewport: ReturnType<typeof createViewportFixture>) =>
        viewport.commands.showTimeWindow(20_000, 50_000),
    ],
    [
      'latest',
      (viewport: ReturnType<typeof createViewportFixture>) => viewport.commands.followLatest(4),
    ],
  ])('leaves %s navigation declarative when history is prepended', (_kind, setNavigation) => {
    const viewport = createViewportFixture({ dataLength: 100 })
    expect(setNavigation(viewport)).toBe(true)
    const before = viewport.readonly.navigation()

    expect(viewport.commands.historyPrepended(25)).toBe(false)
    expect(viewport.readonly.navigation()).toBe(before)
  })

  it('rejects geometry-dependent commands while unmeasured and reprojects on restore', () => {
    const viewport = createViewportFixture({ dataLength: 100 })
    viewport.commands.showTimeWindow(20_000, 50_000)
    const navigation = viewport.readonly.navigation()
    const before = viewport.readonly.viewportState()

    viewport.commands.observeMeasurement(null)
    expect(viewport.readonly.viewportState()).toBeNull()
    expect(viewport.commands.panTo(100)).toBe(false)
    expect(viewport.commands.setZoomLevel(5)).toBe(false)
    expect(viewport.readonly.navigation()).toBe(navigation)

    viewport.commands.observeMeasurement({ width: 800, height: 400, preciseDpr: 1 })
    expect(viewport.readonly.navigation()).toBe(navigation)
    expect(viewport.readonly.viewportState()).toEqual(before)
  })

  it('ignores zero measurements instead of treating them as real geometry', () => {
    const viewport = createViewportFixture({ dataLength: 100 })
    const navigation = viewport.readonly.navigation()
    viewport.commands.observeMeasurement({ width: 0, height: 0, preciseDpr: 1 })
    expect(viewport.readonly.layout()).toBeNull()
    expect(viewport.readonly.navigation()).toBe(navigation)
  })
})
