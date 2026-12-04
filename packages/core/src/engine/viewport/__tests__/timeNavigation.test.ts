/** 可见时间区间：槽位窗口换回真实 bar 索引，缺口留白只占宽度，不产生时间点。 */
import { describe, expect, it } from 'vitest'

import { MAX_GAP_SLOTS, VISIBLE_GAP_SLOTS } from '@/foundation/geometry/barSlots'

import { projectPlot } from '../navigation'
import { visibleTimeRange } from '../timeNavigation'

const HOUR = 3_600_000
const BASE = 1_700_000_000_000
const zoom = { minKWidth: 1, maxKWidth: 20, zoomLevelCount: 10 }

/** 100 根小时线：第 49 根之后空两小时，构成一个休市缺口。 */
const bars = Array.from({ length: 100 }, (_, index) => ({
  timestamp: BASE + index * HOUR + (index >= 50 ? HOUR : 0),
}))
const data = bars.map((bar) => ({ ...bar, price: 10, average: 10, volume: 1 }))

/** 视口左缘落在槽位 45 的快照；缩放固定，只切换缺口上限。 */
function snapshot(maxGapSlots: number) {
  const probe = projectPlot({
    view: 'kline',
    navigation: { kind: 'slots', scroll: 0, zoomLevel: 10, sessionSlotWidth: null },
    width: 800,
    dpr: 1,
    data,
    dataLength: data.length,
    marketSession: null,
    timeShareRange: null,
    gapRatio: 0.2,
    maxGapSlots: MAX_GAP_SLOTS,
    zoom,
  }).snapshot
  const scroll = probe.grid.origin + 45 * probe.grid.step
  return projectPlot({
    view: 'kline',
    navigation: { kind: 'slots', scroll, zoomLevel: 10, sessionSlotWidth: null },
    width: 800,
    dpr: 1,
    data,
    dataLength: data.length,
    marketSession: null,
    timeShareRange: null,
    gapRatio: 0.2,
    maxGapSlots,
    zoom,
  }).snapshot
}

type VisibleRange = NonNullable<ReturnType<typeof visibleTimeRange>>

/** 断点必须落在视口槽位窗口内的真实 bar 上。 */
function expectRealBars(view: ReturnType<typeof snapshot>, range: VisibleRange): void {
  const from = bars.findIndex((bar) => bar.timestamp === range.fromTime)
  const to = bars.findIndex((bar) => bar.timestamp === range.toTime)
  expect(from).toBeGreaterThanOrEqual(0)
  expect(to).toBeGreaterThanOrEqual(from)
  // 端点槽位必须落在视口槽位窗口内，空白槽位不会产出时间点。
  const left = (view.scroll - view.grid.origin) / view.grid.step
  const right = left + view.viewportWidth / view.grid.step
  expect(view.slots.slotOfIndex(from)).toBeGreaterThanOrEqual(Math.ceil(left - 0.5))
  expect(view.slots.slotOfIndex(to)).toBeLessThanOrEqual(Math.floor(right + 0.5))
}

describe('visibleTimeRange', () => {
  it('槽位窗口按上限换回数据索引，区间端点都是真实 bar', () => {
    const hidden = snapshot(MAX_GAP_SLOTS)
    const shown = snapshot(VISIBLE_GAP_SLOTS)
    const hiddenRange = visibleTimeRange(hidden, bars)
    const shownRange = visibleTimeRange(shown, bars)
    expect(hiddenRange).not.toBeNull()
    expect(shownRange).not.toBeNull()

    expectRealBars(hidden, hiddenRange!)
    expectRealBars(shown, shownRange!)

    // 显示空档后缺口占掉可见宽度，右端落在缺口左侧那根真实 bar 上。
    expect(shownRange!.fromTime).toBe(hiddenRange!.fromTime)
    expect(shownRange!.toTime).toBeLessThan(hiddenRange!.toTime)
  })
})
