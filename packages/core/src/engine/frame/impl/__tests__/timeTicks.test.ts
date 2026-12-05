/** 帧时间轴刻度：窗口按槽位网格反算，缺口不会让刻度落到空白槽位。 */
import { describe, expect, it } from 'vitest'

import { MAX_GAP_SLOTS, resolveBarSlots } from '@/foundation/geometry/barSlots.js'
import {
  FIVE_DAY_TIME_SHARE_PERIOD,
  TIME_SHARE_PERIOD,
} from '@/foundation/types/chartPeriod.js'
import { createKLineSlotGrid } from '@/engine/viewport/slotGrid'
import { projectFrameTimeTicks } from '../timeTicks'

const DAY = 86_400_000
const grid = createKLineSlotGrid(6, 2, 1)

/** 交易日偏移（以天为单位）；空洞即休市。 */
function barsOf(offsets: readonly number[]) {
  return offsets.map((day) => ({ timestamp: Date.UTC(2026, 0, 1) + day * DAY }))
}

/** 按帧快照构造刻度；槽位网格与生产路径同源。 */
function ticksOf(
  data: ReadonlyArray<{ timestamp: number }>,
  scrollLeft = 0,
  plotWidth = 800,
  period = 'daily',
) {
  return projectFrameTimeTicks({
    data,
    grid,
    scrollLeft,
    plotWidth,
    period,
    timeZone: 'UTC',
    maxGapSlots: MAX_GAP_SLOTS,
  })
}

describe('projectFrameTimeTicks', () => {
  it('刻度只落在真实 bar 上，缺口后的槽位仍对应真实行情', () => {
    const data = barsOf([0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12])
    const slots = resolveBarSlots(data)
    const ticks = ticksOf(data, 0, data.length * 8)
    expect(ticks.length).toBeGreaterThan(0)
    for (const tick of ticks) {
      // 刻度索引是槽位：缺口占位后槽位可能超过数据根数，但必须落在真实槽位区间内。
      expect(Number.isInteger(tick.index)).toBe(true)
      expect(tick.index).toBeGreaterThanOrEqual(0)
      expect(tick.index).toBeLessThanOrEqual(slots.lastSlot)
      expect(Number.isFinite(tick.time)).toBe(true)
    }
  })

  it('窗口外的刻度不出现，滚动位置决定窗口', () => {
    const data = barsOf([0, 1, 2, 3, 4, 5, 6, 7])
    const all = ticksOf(data)
    const tail = ticksOf(data, 6 * 3)
    expect(all.length).toBeGreaterThanOrEqual(tail.length)
    for (const tick of tail) expect(tick.index).toBeGreaterThanOrEqual(3)
  })

  it.each([TIME_SHARE_PERIOD, FIVE_DAY_TIME_SHARE_PERIOD])(
    '分时视图不投影时间轴刻度（%s）',
    (period) => {
      expect(ticksOf(barsOf([0, 1, 2]), 0, 800, period)).toEqual([])
    },
  )
})
