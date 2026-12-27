/** 视口状态的契约：导航只有一个写入点，几何全部由投影派生。 */
import { describe, expect, it, vi } from 'vitest'
import { createViewportStateDeps } from '../engine/state/__tests__/helpers/createViewportStateDeps'
import { plotNavigation, slotNavigation } from '../engine/viewport/__tests__/helpers/navigation'
import { zoomLevelToKWidth } from '../engine/viewport/zoom'
import {
  batch,
  computed,
  createSignal,
  createSubState,
  effect,
  type ReadonlySignal,
  type WritableSignal,
} from '../foundation/reactivity/signal'

describe('createSubState', () => {
  it('creates derived computed values from writable signals', () => {
    const { signals, readonly } = createSubState({ a: 1, b: 2 }, { sum: (s) => s.a() + s.b() })
    expect(readonly.sum()).toBe(3)
    signals.a.set(10)
    expect(readonly.sum()).toBe(12)
  })

  it('reacts through effect and stops after dispose', () => {
    const { signals, readonly } = createSubState({ a: 1 }, { doubled: (s) => s.a() * 2 })
    const seen: number[] = []
    const stop = effect(() => seen.push(readonly.doubled()))
    signals.a.set(2)
    stop()
    signals.a.set(3)
    expect(seen).toEqual([2, 4])
  })

  it('compares object values by reference before notifying', () => {
    const { signals, readonly } = createSubState({ a: { x: 1, y: 2 } })
    const listener = vi.fn()
    readonly.a.subscribe(listener)
    signals.a.set({ x: 1, y: 2 })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('notifies subscribers when a source signal changes', () => {
    const { signals, readonly } = createSubState({ a: 1 }, { doubled: (s) => s.a() * 2 })
    const listener = vi.fn()
    readonly.doubled.subscribe(listener)
    signals.a.set(3)
    expect(listener).toHaveBeenCalledTimes(1)
    expect(readonly.doubled()).toBe(6)
  })

  it('defers notifications from multiple writes in one batch', () => {
    const { signals, readonly } = createSubState({ a: 1, b: 2 }, { sum: (s) => s.a() + s.b() })
    const listener = vi.fn()
    readonly.sum.subscribe(listener)
    batch(() => {
      signals.a.set(10)
      signals.b.set(20)
    })
    expect(listener).toHaveBeenCalledTimes(1)
    expect(readonly.sum()).toBe(30)
  })
})

describe('viewportState', () => {
  const deps = (dataLength?: number) =>
    createViewportStateDeps({
      ...(dataLength !== undefined ? { dataLength } : {}),
      initialZoomLevel: 1,
      zoomLevelCount: 20,
      minKWidth: 1,
      maxKWidth: 100,
    })

  it('derives geometry from navigation and measurements only', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewport = createViewportState(deps())
    viewport.commands.observeMeasurement({ width: 800, height: 600, preciseDpr: 2 })

    expect(viewport.readonly.viewWidth()).toBe(800)
    expect(viewport.readonly.viewHeight()).toBe(600)
    expect(viewport.readonly.plotWidth()).toBe(800)
    expect(viewport.readonly.plotHeight()).toBe(570)

    const state = viewport.readonly.viewportState()
    expect(state).not.toBeNull()
    const expectedWidth = zoomLevelToKWidth(
      plotNavigation(viewport.readonly.navigation()).zoomLevel,
      {
        minKWidth: 1,
        maxKWidth: 100,
        zoomLevelCount: 20,
      },
    )
    expect(state!.plotWidth).toBe(800)
    expect(state!.plotHeight).toBe(570)
    expect(state!.visibleFrom).toBeGreaterThanOrEqual(0)
    expect(state!.visibleFrom).toBeLessThan(state!.visibleTo)
    expect(state!.kWidth).toBe(expectedWidth)
    expect(state!.kGap).toBeGreaterThanOrEqual(0)
  })

  it('turns a pixel pan into a logical slot intent without storing pixel geometry', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewport = createViewportState(deps())
    viewport.commands.observeMeasurement({ width: 800, height: 600, preciseDpr: 1 })
    const before = viewport.readonly.scroll()

    expect(viewport.commands.panTo(100)).toBe(true)
    expect(viewport.readonly.scroll()).not.toBe(before)
    expect(slotNavigation(viewport.readonly.navigation()).slot).toBeCloseTo(
      ((viewport.readonly.scroll() ?? 0) - (viewport.readonly.slotGrid()?.origin ?? 0)) /
        (viewport.readonly.slotGrid()?.step ?? 1),
      8,
    )
    expect(viewport.readonly.domScroll()).toBe(viewport.readonly.scroll()! + 800)
  })

  it('rejects invalid navigation instead of substituting a value', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewport = createViewportState(deps())
    viewport.commands.observeMeasurement({ width: 800, height: 600, preciseDpr: 1 })
    viewport.commands.panTo(100)
    const before = viewport.readonly.navigation()

    expect(viewport.commands.panTo(Number.NaN)).toBe(false)
    expect(viewport.commands.setZoomLevel(Number.POSITIVE_INFINITY)).toBe(false)
    expect(viewport.readonly.navigation()).toBe(before)
  })

  it('keeps navigation intact while measurement disappears and restores', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewport = createViewportState(deps())
    viewport.commands.observeMeasurement({ width: 800, height: 600, preciseDpr: 1 })
    viewport.commands.showTimeWindow(20_000, 50_000)
    const before = viewport.readonly.navigation()
    const visibleBefore = viewport.readonly.viewportState()

    viewport.commands.observeMeasurement(null)
    expect(viewport.readonly.viewportState()).toBeNull()
    expect(viewport.readonly.navigation()).toBe(before)
    expect(viewport.commands.panTo(100)).toBe(false)

    viewport.commands.observeMeasurement({ width: 800, height: 600, preciseDpr: 1 })
    expect(viewport.readonly.navigation()).toBe(before)
    expect(viewport.readonly.viewportState()).toEqual(visibleBefore)
  })

  it('reprojects to bounds when data shrinks without rewriting navigation', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewportDeps = deps(10)
    const viewport = createViewportState(viewportDeps)
    viewport.commands.observeMeasurement({ width: 100, height: 100, preciseDpr: 1 })
    viewport.commands.setSlots(100, 4)

    const bounded = viewport.readonly.scroll()!
    expect(bounded).toBe(viewport.readonly.viewSnapshot()!.scrollBounds.max)
    const navigation = viewport.readonly.navigation()

    viewportDeps.dataLength$.set(1)
    expect(viewport.readonly.scroll()).toBeLessThanOrEqual(bounded)
    expect(viewport.readonly.navigation()).toBe(navigation)
  })

  it('batches dimension writes into one notification', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewport = createViewportState(deps())
    const listener = vi.fn()
    viewport.readonly.viewWidth.subscribe(listener)
    viewport.readonly.viewHeight.subscribe(listener)
    viewport.commands.observeMeasurement({ width: 200, height: 150, preciseDpr: 1.5 })
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('keeps the configured future slots when zooming to the latest bar', async () => {
    const { createViewportState } = await import('../engine/state/viewportState')
    const viewport = createViewportState(deps(200))
    viewport.commands.observeMeasurement({ width: 600, height: 400, preciseDpr: 1 })

    viewport.commands.setZoomLevel(20)
    expect(plotNavigation(viewport.readonly.navigation()).zoomLevel).toBe(20)
    expect(viewport.readonly.projected()?.snapshot.kWidth).toBeCloseTo(100, 6)
    const latest = viewport.readonly.latestScroll.peek()
    expect(latest).not.toBeNull()
    expect(viewport.readonly.visibleRange()?.end).toBeGreaterThanOrEqual(200)
    expect(viewport.readonly.canScrollToLatest()).toBe(false)

    viewport.commands.setSlots(0, 20)
    expect(viewport.readonly.canScrollToLatest()).toBe(true)
    viewport.commands.followLatest(20)
    expect(viewport.readonly.canScrollToLatest()).toBe(false)
  })
})
