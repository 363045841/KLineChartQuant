/** 数据索引 ↔ 槽位映射：默认隐藏空档（与 TradingView 一致），缺口与连续段同为一槽一根。 */
import { describe, expect, it } from 'vitest'

import { createIdentityBarSlots, MAX_GAP_SLOTS, resolveBarSlots } from '../barSlots'

const HOUR = 3_600_000

/** 小时偏移；偏移之间的空洞就是休市。 */
function barsOf(offsets: readonly number[]) {
  return offsets.map((hour) => ({ timestamp: hour * HOUR }))
}

describe('resolveBarSlots', () => {
  it('默认隐藏空档：缺口不占额外槽位', () => {
    expect(MAX_GAP_SLOTS).toBe(1)
    const slots = resolveBarSlots(barsOf([0, 1, 4]))
    expect(slots.lastSlot).toBe(2)
    for (let index = -2; index <= 5; index += 1)
      expect(slots.slotOfIndex(index)).toBe(index)
  })

  it.each([
    ['空序列', [] as number[], [], -1],
    ['单根', [0], [0], 0],
    ['连续序列恒等', [0, 1, 2, 3], [0, 1, 2, 3], 3],
    ['跨休市小时仍一槽一根', [0, 1, 4], [0, 1, 2], 2],
    ['重复时间戳不倒退', [0, 0, 1], [0, 1, 2], 2],
  ])('槽位与数据索引一一对应：%s', (_label, offsets, expected, lastSlot) => {
    const slots = resolveBarSlots(barsOf(offsets))
    expect(expected.map((_, index) => slots.slotOfIndex(index))).toEqual(expected)
    expect(slots.lastSlot).toBe(lastSlot)
  })

  it('双向换算在恒等映射下互为逆运算', () => {
    const slots = resolveBarSlots(barsOf([0, 1, 4, 5]))
    expect(slots.indexAtSlot(2)).toBe(2)
    expect(slots.indexAtOrBeforeSlot(2.4)).toBe(2)
    expect(slots.indexAtOrAfterSlot(2.4)).toBe(3)
    expect(slots.nearestIndexAtSlot(2.4)).toBe(2)
    expect(slots.nearestIndexAtSlot(2.6)).toBe(3)
  })

  it('越界索引按一槽一根向两端延续', () => {
    const slots = resolveBarSlots(barsOf([0, 1, 2, 3]))
    expect(slots.slotOfIndex(-3)).toBe(-3)
    expect(slots.slotOfIndex(8)).toBe(8)
    expect(slots.indexAtSlot(-2)).toBe(-2)
    expect(slots.indexAtSlot(9)).toBe(9)
    expect(slots.nearestIndexAtSlot(-4.4)).toBe(-4)
  })

  it('同一数据快照共享映射，数据修订后重新计算', () => {
    const bars = barsOf([0, 1, 3])
    const first = resolveBarSlots(bars)
    expect(resolveBarSlots(bars)).toBe(first)
    bars[bars.length - 1] = { timestamp: 5 * HOUR }
    expect(resolveBarSlots(bars).slotOfIndex(2)).toBe(2)
  })
})

describe('createIdentityBarSlots', () => {
  it('分时视图的索引与槽位一一对应', () => {
    const slots = createIdentityBarSlots(4)
    expect(slots.lastSlot).toBe(3)
    expect(slots.slotOfIndex(7)).toBe(7)
    expect(slots.indexAtSlot(2.5)).toBe(2.5)
    expect(slots.indexAtOrBeforeSlot(2.5)).toBe(2)
    expect(slots.indexAtOrAfterSlot(2.5)).toBe(3)
    expect(slots.nearestIndexAtSlot(2.5)).toBe(3)
  })
})
