/** 预置完整链路：覆盖加载 → 一次提交定位 → 可见窗口派生高亮。 */
// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type BarCapability, KLinePeriod } from '@/data/provider/types.js'
import { Chart, type ChartOptions } from '../chart/index'
import {
  createTestProvider,
  MS_PER_DAY,
  makeBarsPage,
  makeKLine,
  registerTestProvider,
  unregisterTestProvider,
} from '../data/__tests__/helpers/chartDataManagerTestKit'
import { MAIN_PANE_ID } from '../pane/types'
import { createChartDom, installChartDomStubs, stubAnimationFrame } from './helpers/chartDomTestKit'
import { createTestChartRuntime } from './helpers/chartLifecycleTestKit'
import { dailySpec, installDailySource } from './helpers/dailyBarsTestKit'

const options: ChartOptions = {
  yPaddingPx: 0,
  rightAxisWidth: 0,
  leftAxisWidth: 0,
  bottomAxisHeight: 24,
  minKWidth: 1,
  maxKWidth: 200,
  panes: [{ id: MAIN_PANE_ID, ratio: 1 }],
}

const DAY_COUNT = 400
const SUPPORTED_PERIODS = [KLinePeriod.Min1, KLinePeriod.Daily, KLinePeriod.Weekly]
const HISTORY_END = Date.UTC(2026, 10, 20)

/** 提供一小时的分钟线和可分页的日线、周线。 */
function installMultiPeriodSource() {
  const periods = new Map<KLinePeriod, { count: number; step: number }>([
    [KLinePeriod.Min1, { count: 60, step: 60_000 }],
    [KLinePeriod.Daily, { count: 400, step: MS_PER_DAY }],
    [KLinePeriod.Weekly, { count: 60, step: 7 * MS_PER_DAY }],
  ])
  const provider = createTestProvider({
    barPeriods: SUPPORTED_PERIODS,
    fetchBars: {
      async fetch({ period, beforeTimestamp, limit, instrument }) {
        const series = periods.get(period)
        if (!series) throw new Error(`Unexpected period: ${period}`)
        const dataset = Array.from(
          { length: series.count },
          (_, index) => HISTORY_END - (series.count - 1 - index) * series.step,
        )
        const eligible = dataset.filter(
          (timestamp) => beforeTimestamp === undefined || timestamp < beforeTimestamp,
        )
        const pageSize = Math.min(limit, 40)
        return {
          ...makeBarsPage(eligible.slice(-pageSize).map(makeKLine), {
            instrumentId: instrument.id,
            olderData: eligible.length > pageSize ? 'available' : 'exhausted',
          }),
          period,
        }
      },
    },
  })
  const spec = dailySpec()
  const bars: BarCapability = { periods: SUPPORTED_PERIODS, adjustments: ['none'] }
  registerTestProvider(provider)
  return {
    ...spec,
    period: KLinePeriod.Min1,
    instrument: { ...spec.instrument, capabilities: { ...spec.instrument.capabilities, bars } },
  }
}

describe('Chart range preset flow', () => {
  let chart: Chart
  let restoreDom: () => void

  beforeEach(() => {
    restoreDom = installChartDomStubs()
    stubAnimationFrame()
    chart = new Chart(createChartDom(1000, 600), options, createTestChartRuntime())
  })

  afterEach(async () => {
    await chart.destroy()
    restoreDom()
    unregisterTestProvider()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it.each([
    { width: 1000, period: KLinePeriod.Daily },
    { width: 320, period: KLinePeriod.Weekly },
  ])('loads and fits one year from minute bars on a $width px plot', async ({ width, period }) => {
    const spec = installMultiPeriodSource()
    chart.resize({ width, height: 600, dpr: 1 })
    await chart.setPrimaryMarket(spec)
    const start = HISTORY_END - 365 * MS_PER_DAY
    expect(chart.getData()[0]?.timestamp).toBeGreaterThan(start)

    await chart.applyRangePreset('1Y', SUPPORTED_PERIODS)

    expect(chart.kernel.dataManager.readonly.currentSpec.peek()?.period).toBe(period)
    const bars = chart.getData()
    expect(bars[0]?.timestamp).toBeLessThanOrEqual(start)
    const { visibleFrom, visibleTo } = chart.viewport.peek()!
    expect(visibleFrom).toBeLessThanOrEqual(bars.findIndex((bar) => bar.timestamp >= start))
    expect(visibleTo).toBeGreaterThanOrEqual(bars.length)
    expect(chart.activeRangePreset.peek()).toBe('1Y')
  })

  it('covers the preset window, frames it and derives the active chip', async () => {
    const { dataset } = installDailySource(DAY_COUNT)
    chart.setPrimaryMarket(dailySpec())
    await vi.waitFor(() => expect(chart.data.peek()).toHaveLength(DAY_COUNT))

    const window = chart.getPresetWindow('1M')
    expect(window).not.toBeNull()
    await expect(chart.ensureCoverageFrom(window!.from)).resolves.toBe('covered')
    chart.frameTimeRange(window!.from, dataset.at(-1)!)

    const viewport = chart.viewport.peek()!
    expect(viewport.visibleTo).toBeGreaterThanOrEqual(DAY_COUNT)
    expect(viewport.visibleFrom).toBeGreaterThan(DAY_COUNT - 40)
    expect(chart.activeRangePreset.peek()).toBe('1M')
  })

  it('drops the derived chip once the view leaves the newest bar', async () => {
    installDailySource(DAY_COUNT)
    chart.setPrimaryMarket(dailySpec())
    await vi.waitFor(() => expect(chart.data.peek()).toHaveLength(DAY_COUNT))

    const window = chart.getPresetWindow('1M')!
    chart.frameTimeRange(window.from, window.to)
    expect(chart.activeRangePreset.peek()).toBe('1M')

    chart.scrollByBars(-20)
    expect(chart.activeRangePreset.peek()).toBeNull()
  })

  it('loads and frames all available history', async () => {
    installDailySource(DAY_COUNT)
    chart.setPrimaryMarket(dailySpec())
    await vi.waitFor(() => expect(chart.data.peek()).toHaveLength(DAY_COUNT))

    await chart.applyRangePreset('ALL', [KLinePeriod.Daily])

    expect(chart.viewport.peek()!.visibleFrom).toBeLessThanOrEqual(2)
    expect(chart.activeRangePreset.peek()).toBe('ALL')
  })
})
