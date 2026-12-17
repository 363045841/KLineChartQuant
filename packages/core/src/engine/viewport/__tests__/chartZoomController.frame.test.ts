/**
 * ChartZoomController.frame 契约：缩放与滚动落在同一次导航提交。
 *
 * 数值基准：dpr=1、plotWidth=1000、dataLength=10。
 */
import { describe, expect, it } from 'vitest'
import { plotNavigation, slotNavigation } from './helpers/navigation'
import { createZoomControllerFixture as makeController } from './helpers/zoomControllerFixture'

describe('ChartZoomController.frame', () => {
  it('commits the zoom level and the anchored scroll together', () => {
    const { controller, viewport } = makeController()

    controller.frame({ level: 4.5, anchorSlot: 7.5 })

    const navigation = slotNavigation(viewport.readonly.navigation())
    const view = viewport.readonly.viewSnapshot()
    expect(navigation.zoomLevel).toBeCloseTo(4.5, 8)
    expect(view).not.toBeNull()
    expect(view!.scroll + 0).toBeCloseTo(view!.grid.origin + navigation.slot * view!.grid.step, 8)
    expect(viewport.readonly.viewportState()?.zoomLevel).toBeCloseTo(4.5, 8)
  })

  it('clamps the target level to the configured range', () => {
    const { controller, viewport } = makeController()

    controller.frame({ level: 99, anchorSlot: 0 })

    expect(plotNavigation(viewport.readonly.navigation()).zoomLevel).toBe(6)
  })

  it('ignores non-finite targets without writing navigation', () => {
    const { controller, viewport } = makeController()
    const before = viewport.readonly.navigation()

    controller.frame({ level: Number.NaN, anchorSlot: 0 })
    controller.frame({ level: 2, anchorSlot: Number.NaN })

    expect(viewport.readonly.navigation()).toBe(before)
  })
})
