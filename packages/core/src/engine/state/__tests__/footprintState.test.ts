/** 足迹状态：能力、需求、档位与渲染投影的单一推导源。 */
import { describe, expect, it } from 'vitest'
import { FOOTPRINT_ROW_MODES, FOOTPRINT_TEXT_MODES } from '@/components/footprint/types.js'
import {
  createStateFixture,
  makeBars,
  OLD_BASE,
  readActiveDemand,
  testInstrument,
  wireBar,
} from '@/engine/__tests__/helpers/footprintTestKit.js'

describe('createFootprintState', () => {
  it('only becomes active when footprint mode and capability are both present', () => {
    const h = createStateFixture()
    h.publishBars(makeBars(OLD_BASE))
    h.setVisible(0, 3)
    expect(h.state.readonly.demand.peek().kind).toBe('inactive')

    h.enableFootprint()
    expect(h.state.readonly.supported.peek()).toBe(true)
    expect(h.state.readonly.enabled.peek()).toBe(true)
    readActiveDemand(h.state)

    const unsupported = createStateFixture()
    unsupported.publishBars(makeBars(OLD_BASE), { ...testInstrument, capabilities: {} })
    unsupported.enableFootprint()
    expect(unsupported.state.readonly.supported.peek()).toBe(false)
    expect(unsupported.state.readonly.demand.peek().kind).toBe('unsupported')

    const pending = createStateFixture()
    pending.enableFootprint()
    expect(pending.state.readonly.demand.peek().kind).toBe('pending')
    pending.publishBars(makeBars(OLD_BASE))
    readActiveDemand(pending.state)
  })

  it.each([
    { name: 'a live last bar', base: () => Date.now() - 150_000 },
    { name: 'an already closed last bar', base: () => OLD_BASE },
  ])('derives visible ranges and the tail for $name', ({ base }) => {
    const h = createStateFixture()
    const start = base()
    h.publishBars(makeBars(start))
    h.enableFootprint()
    h.setVisible(0, 3)

    const demand = readActiveDemand(h.state)
    expect(demand.rowSize).toBe('1')
    expect(demand.ranges).toEqual([
      { from: start, to: start + 60_000 },
      { from: start + 60_000, to: start + 120_000 },
      { from: start + 120_000, to: start + 180_000 },
    ])
    // 时间判断属于控制器；state 只表达最后一根的边界。
    expect(demand.tail).toEqual({ from: start + 120_000, to: start + 180_000 })
  })

  it('pins the fitted row size until the fit inputs change', () => {
    const h = createStateFixture()
    h.settings.set({
      ...h.settings.peek(),
      footprintRowMode: FOOTPRINT_ROW_MODES.AverageRange,
      footprintRowPeriod: 1,
      footprintTargetRows: 2,
    })
    h.publishBars(makeBars(OLD_BASE, 3))
    h.enableFootprint()
    h.setVisible(0, 3)

    const first = readActiveDemand(h.state)
    expect(first.rowSize).toBe('0.8')

    // 新 K 线改变振幅样本，但序列身份与档位保持固定，旧桶不会被清空。
    h.publishBars([
      ...makeBars(OLD_BASE, 3),
      { timestamp: OLD_BASE + 180_000, open: 1, high: 10, low: 0.5, close: 2 },
    ])
    const appended = readActiveDemand(h.state)
    expect(appended.rowSize).toBe('0.8')
    expect(appended.seriesKey).toBe(first.seriesKey)

    // 显式分行参数变化才重新拟合。
    h.settings.set({ ...h.settings.peek(), footprintTargetRows: 4 })
    const refitted = readActiveDemand(h.state)
    expect(refitted.rowSize).toBe('0.4')
    expect(refitted.seriesKey).not.toBe(first.seriesKey)
  })

  it('projects the snapshot with the selected metric and text mode', () => {
    const h = createStateFixture()
    h.publishBars(makeBars(OLD_BASE))
    h.enableFootprint()
    h.setVisible(0, 3)
    h.state.actions.setSnapshot({ revision: 1, bars: new Map([[OLD_BASE, wireBar(OLD_BASE)]]) })

    const volume = h.state.readonly.renderState.peek()
    expect(volume?.textMode).toBe(FOOTPRINT_TEXT_MODES.BidAsk)
    expect(volume?.series.bars[0]?.cells[0]?.ask).toBe('2')

    h.settings.set({ ...h.settings.peek(), footprintMetric: 'turnover' })
    const turnover = h.state.readonly.renderState.peek()
    expect(turnover?.series.bars[0]?.cells[0]?.ask).toBe('20')
  })
})
