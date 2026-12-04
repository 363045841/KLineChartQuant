/** 足迹投影：K 线对齐、展示口径、delta 与对角不平衡。 */
import { describe, expect, it } from 'vitest'
import { FOOTPRINT_TEXT_MODES } from '@/components/footprint/types.js'
import type { FootprintBar as WireBar, FootprintSnapshot } from '@/data/footprint/types.js'
import type { KLineData } from '@/foundation/types/price.js'
import { projectFootprint } from '../buildFootprint.js'

const data: ReadonlyArray<KLineData> = [
  { timestamp: 1000, open: 1, high: 2, low: 0.5, close: 1.5 },
  { timestamp: 2000, open: 1, high: 2, low: 0.5, close: 1.5 },
]

const wire: WireBar = {
  timestamp: 1000,
  from: 1000,
  to: 2000,
  cells: [
    { tier: 10, price: '100', bid: '25', ask: '1', bidTurnover: '2500', askTurnover: '100' },
    { tier: 11, price: '101', bid: '1', ask: '60', bidTurnover: '101', askTurnover: '6060' },
    { tier: 12, price: '102', bid: '1', ask: '1', bidTurnover: '102', askTurnover: '102' },
  ],
}

function snapshotOf(bar: WireBar): FootprintSnapshot {
  return { revision: 1, bars: new Map([[bar.timestamp, bar]]) }
}

describe('projectFootprint', () => {
  it('aligns bars to the chart and leaves uncovered bars undefined', () => {
    const state = projectFootprint({
      data,
      snapshot: snapshotOf(wire),
      rowSize: '1',
      metric: 'volume',
      textMode: FOOTPRINT_TEXT_MODES.BidAsk,
      imbalanceRatio: 2,
    })
    expect(state.series.bars).toHaveLength(2)
    expect(state.series.bars[0]?.cells).toHaveLength(3)
    expect(state.series.bars[1]).toBeUndefined()
  })

  it('switches display values by metric without touching volume-based imbalance', () => {
    const volume = projectFootprint({
      data,
      snapshot: snapshotOf(wire),
      rowSize: '1',
      metric: 'volume',
      textMode: FOOTPRINT_TEXT_MODES.BidAsk,
      imbalanceRatio: 2,
    }).series.bars[0]!
    const turnover = projectFootprint({
      data,
      snapshot: snapshotOf(wire),
      rowSize: '1',
      metric: 'turnover',
      textMode: FOOTPRINT_TEXT_MODES.BidAsk,
      imbalanceRatio: 2,
    }).series.bars[0]!

    expect(volume.cells[0]?.bid).toBe('25')
    expect(turnover.cells[0]?.bid).toBe('2500')
    // tier 10 的 bid=25 对比上一档（tier 11）的 ask=60：25 >= 60*2 不成立。
    expect(volume.cells[0]?.bidImbalance).toBe(false)
    // tier 11 的 ask=60 对比下一档（tier 10）的 bid=25：60 >= 25*2 成立。
    expect(volume.cells[1]?.askImbalance).toBe(true)
    expect(turnover.cells[1]?.askImbalance).toBe(true)
    // 缺邻档时不做不平衡判定。
    expect(volume.cells[2]?.bidImbalance).toBe(false)
  })

  it('computes delta in the displayed metric and trims float noise', () => {
    const state = projectFootprint({
      data,
      snapshot: snapshotOf(wire),
      rowSize: '1',
      metric: 'volume',
      textMode: FOOTPRINT_TEXT_MODES.Delta,
      imbalanceRatio: 2,
    })
    // ask 合计 62，bid 合计 27。
    expect(state.series.bars[0]?.delta).toBe('35')
  })

  it('keeps the chart text mode in the render state', () => {
    const state = projectFootprint({
      data,
      snapshot: snapshotOf(wire),
      rowSize: '1',
      metric: 'volume',
      textMode: FOOTPRINT_TEXT_MODES.Delta,
      imbalanceRatio: 2,
    })
    expect(state.textMode).toBe(FOOTPRINT_TEXT_MODES.Delta)
  })
})
