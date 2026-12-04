/** 公共坐标 API：真实行情插值、两端外推、槽位取整、缺口留白与价格轴双向一致。 */
import { describe, expect, it } from 'vitest'
import { createMockRenderContext } from '@/engine/__tests__/helpers/renderTestKit.js'
import { resolveBarSlots, VISIBLE_GAP_SLOTS } from '@/engine/viewport/barSlots.js'
import { createKLineSlotGrid } from '@/engine/viewport/slotGrid.js'

/** 三根等距 K 线，常规槽距 1000ms。 */
const EQUAL_TIMES = [1000, 2000, 3000] as const

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** 构造指定时间序列的 K 线帧上下文，只声明坐标换算关心的字段。 */
function contextFor(timestamps: readonly number[]) {
  return createMockRenderContext({
    data: timestamps.map((timestamp) => ({ timestamp, open: 1, high: 1, low: 1, close: 1 })),
  })
}

describe('公开图表坐标 API', () => {
  it.each([
    [0, -1, -1, 0],
    [1000, 0, 0, 1000],
    [1250, 0.25, 0, 1000],
    [2000, 1, 1, 2000],
    [2500, 1.5, 2, 3000],
    [3000, 2, 2, 3000],
    [4500, 3.5, 4, 5000],
    [7000, 6, 6, 7000],
  ])('时间 %s → 连续位置 %s / 槽位 %s / 槽位时间 %s', (time, index, slot, slotTime) => {
    const api = contextFor(EQUAL_TIMES).coordinates
    expect(api.timeToLogical(time)).toBe(index)
    expect(api.logicalToTime(index)).toBe(time)
    expect(api.timeToSlot(time)).toBe(slot)
    expect(api.slotToTime(slot)).toBe(slotTime)
    expect(api.timeToSlot(slotTime)).toBe(slot)
  })

  it('休市长间隔不改变常规槽距，两端都按同一节奏外推', () => {
    const HOUR = 3_600_000
    const start = Date.UTC(2026, 0, 5)
    const timestamps = [0, 1, 2, 3, 4, 7].map((hour) => start + hour * HOUR)
    const api = contextFor(timestamps).coordinates
    const last = timestamps[timestamps.length - 1]!
    // 隐藏空档：缺口不占额外槽位，末根之后按一槽一根外推。
    expect(api.timeToLogical(last + HOUR)).toBe(6)
    expect(api.slotToTime(6)).toBe(last + HOUR)
    expect(api.logicalToTime(-1)).toBe(start - HOUR)
    expect(api.timeToSlot(start - HOUR)).toBe(-1)
  })

  it('单根 K 线只有自身槽位，不凭空推算未来或过去', () => {
    const api = contextFor([1000]).coordinates
    expect(api.timeToSlot(1000)).toBe(0)
    expect(api.timeToLogical(2000)).toBeNull()
    expect(api.logicalToTime(1)).toBeNull()
    expect(api.slotToTime(-1)).toBeNull()
  })

  it.each([1, 1.25, 2])('像素比 %s 下横坐标与对数价格轴双向一致', (dpr) => {
    const api = createMockRenderContext({
      dpr,
      scrollLeft: 16,
      pane: { yAxis: { priceToY: (price) => Math.log(price), yToPrice: (y) => Math.exp(y) } },
    }).coordinates
    const x = api.logicalToX(2.5)
    expect(x).not.toBeNull()
    expect(api.xToLogical(x!)).toBeCloseTo(2.5)
    expect(api.yToPrice(api.priceToY(100)!)).toBeCloseTo(100)
  })

  it('视口外的槽位与像素互为逆运算，整槽取整只发生在吸附入口', () => {
    const api = createMockRenderContext().coordinates
    const x = api.logicalToX(120)
    expect(x).not.toBeNull()
    expect(api.xToLogical(x!)).toBeCloseTo(120)
    expect(api.xToSlot(x!)).toBe(120)
  })

  it('隐藏空档：缺口不占额外槽位，投影与反算保持一槽一根', () => {
    const HOUR = 3_600_000
    const data = [0, 1, 2, 3, 4, 6, 7, 8].map((hour) => ({
      timestamp: Date.UTC(2026, 0, 1) + hour * HOUR,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
    }))
    const slots = resolveBarSlots(data)
    const grid = createKLineSlotGrid(6, 2, 1)
    const api = createMockRenderContext({
      data,
      kLineCenters: data.map((_, index) => grid.origin + slots.slotOfIndex(index) * grid.step),
      range: { start: 0, end: data.length },
      kWidth: 6,
      kGap: 2,
      dpr: 1,
    }).coordinates

    // 缺口压缩：第 5 根仍占槽位 5，与连续序列一致。
    expect(slots.slotOfIndex(5)).toBe(5)
    expect(api.logicalToX(5)).toBeCloseTo(grid.origin + 5 * grid.step, 6)

    // 相邻两根之间只有中点，不存在额外的空白槽位。
    const midX = grid.origin + 4.5 * grid.step
    expect(api.xToLogical(midX)).toBeCloseTo(4.5, 6)

    // 可见区外按一槽一根延续。
    expect(api.xToLogical(grid.origin + 9 * grid.step)).toBeCloseTo(9, 6)
    expect(api.logicalToX(9)).toBeCloseTo(grid.origin + 9 * grid.step, 6)
  })

  it('显示空档：时间投影与槽位网格共用同一缺口上限', () => {
    const HOUR = 3_600_000
    const start = Date.UTC(2026, 0, 1)
    // 第 4 根与第 5 根之间空两小时，显示空档后占两槽。
    const data = [0, 1, 2, 3, 4, 6].map((hour) => ({
      timestamp: start + hour * HOUR,
      open: 1,
      high: 1,
      low: 1,
      close: 1,
    }))
    const slots = resolveBarSlots(data, VISIBLE_GAP_SLOTS)
    const grid = createKLineSlotGrid(6, 2, 1)
    const api = createMockRenderContext({
      data,
      barSlots: slots,
      kLineCenters: data.map((_, index) => grid.origin + slots.slotOfIndex(index) * grid.step),
      range: { start: 0, end: data.length },
      kWidth: 6,
      kGap: 2,
      dpr: 1,
    }).coordinates

    // 第 5 根落在槽位 6，缺口中间留出一根空白槽位。
    expect(slots.slotOfIndex(5)).toBe(6)
    expect(api.logicalToX(5)).toBeCloseTo(grid.origin + 6 * grid.step, 6)
    expect(api.logicalToX(4.5)).toBeCloseTo(grid.origin + 5 * grid.step, 6)

    // 时间投影按同一上限插值：缺口正中间的时间落在空白槽位，而不是被压缩。
    const gapMid = start + 5 * HOUR
    expect(api.timeToLogical(gapMid)).toBe(5)
    expect(api.slotToTime(5)).toBe(gapMid)
    expect(api.xToLogical(grid.origin + 5 * grid.step)).toBeCloseTo(4.5, 6)
  })

  it('同一绝对时间在不同周期下都保持连续位置的双向一致', () => {
    const time = Date.UTC(2026, 0, 5, 10, 15)
    for (const minutes of [5, 60, 240]) {
      const start = Date.UTC(2026, 0, 5, 8)
      const api = contextFor(
        Array.from({ length: 100 }, (_, i) => start + i * minutes * MINUTE),
      ).coordinates
      const index = api.timeToLogical(time)
      expect(index).not.toBeNull()
      expect(api.logicalToTime(index!)).toBe(time)
    }
  })
})
