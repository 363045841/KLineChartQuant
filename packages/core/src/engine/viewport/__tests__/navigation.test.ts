/** 导航纯契约：非法输入拒绝、无测量不投影、槽位坐标与像素几何解耦。 */
import { describe, expect, it } from 'vitest'
import {
  clampNavigation,
  initialNavigation,
  type PlotNavigation,
  type ProjectPlotInput,
  projectPlot,
  timeWindowToSlots,
} from '../navigation'

const zoom = { minKWidth: 1, maxKWidth: 20, zoomLevelCount: 10 }
const bars = Array.from({ length: 100 }, (_, index) => ({ timestamp: 1_000 + index * 1_000 }))
const data = bars.map((bar) => ({ ...bar, price: 10, average: 10, volume: 1 }))

const input = (navigation: PlotNavigation, width: number | null = 800): ProjectPlotInput => ({
  view: 'kline',
  navigation,
  geometry: width === null ? null : { width, dpr: 1 },
  data,
  dataLength: data.length,
  marketSession: null,
  timeShareRange: null,
  gapRatio: 0.2,
  zoom,
})

const project = (navigation: PlotNavigation, width: number | null = 800) =>
  projectPlot(input(navigation, width))

describe('clampNavigation', () => {
  it('rejects non-finite coordinates instead of substituting values', () => {
    expect(
      clampNavigation(
        { kind: 'slots', slot: Number.NaN, zoomLevel: 3, sessionSlotWidth: null },
        zoom,
      ),
    ).toBeNull()
    expect(
      clampNavigation({ kind: 'latest', zoomLevel: Number.POSITIVE_INFINITY }, zoom),
    ).toBeNull()
    expect(clampNavigation({ kind: 'time', fromTime: 2, toTime: 1 }, zoom)).toBeNull()
  })

  it('clamps zoom and normalizes unusable session slot width', () => {
    expect(
      clampNavigation({ kind: 'slots', slot: 10, zoomLevel: 99, sessionSlotWidth: 0 }, zoom),
    ).toEqual({ kind: 'slots', slot: 10, zoomLevel: 10, sessionSlotWidth: null })
  })
})

describe('projectPlot', () => {
  it('returns no projection without valid measurement', () => {
    expect(project(initialNavigation(3), null)).toBeNull()
    expect(project({ kind: 'latest', zoomLevel: 3 }, 0)).toBeNull()
  })

  it('maps a logical slot intent to pixels using the current grid', () => {
    const result = project({ kind: 'slots', slot: 24.5, zoomLevel: 4, sessionSlotWidth: null })
    expect(result).not.toBeNull()
    const { snapshot } = result!
    expect(snapshot.grid.origin + 24.5 * snapshot.grid.step).toBeCloseTo(snapshot.scroll, 8)
  })

  it('keeps the same slot intent across widths; only the pixel projection changes', () => {
    const nav: PlotNavigation = { kind: 'slots', slot: 30, zoomLevel: 4, sessionSlotWidth: null }
    const narrow = project(nav, 400)!
    const wide = project(nav, 800)!
    expect(narrow.snapshot.grid.step).toBeCloseTo(wide.snapshot.grid.step, 8)
    expect(narrow.snapshot.scroll).toBeCloseTo(wide.snapshot.scroll, 8)
  })

  it('pins latest to the newest bar and resolves a covered time window', () => {
    const latest = project({ kind: 'latest', zoomLevel: 6 })!
    const time = project({
      kind: 'time',
      fromTime: bars[20]!.timestamp,
      toTime: bars[40]!.timestamp,
    })!
    expect(latest.snapshot.range.end).toBeGreaterThanOrEqual(98)
    expect(time.snapshot.range.start).toBeGreaterThanOrEqual(18)
    expect(time.snapshot.range.start).toBeLessThanOrEqual(20)
  })
})

describe('timeWindowToSlots', () => {
  it('returns null for unmeasured width or datasource gaps', () => {
    const geometry = { plotWidth: 800, dpr: 1, gapRatio: 0.2 }
    expect(timeWindowToSlots(bars, 1_000, 2_000, { ...geometry, plotWidth: 0 }, zoom)).toBeNull()
    expect(timeWindowToSlots(bars, 0, 500, geometry, zoom)).toBeNull()
  })

  it('produces a logical slot anchor, not a pixel scroll', () => {
    const slots = timeWindowToSlots(
      bars,
      bars[20]!.timestamp,
      bars[40]!.timestamp,
      {
        plotWidth: 800,
        dpr: 1,
        gapRatio: 0.2,
      },
      zoom,
    )
    expect(slots).not.toBeNull()
    expect(slots!.slot).toBeGreaterThanOrEqual(19)
    expect(slots!.slot).toBeLessThanOrEqual(20)
  })
})
