/** 逻辑索引到屏幕 X 的投影：封口帧中心步长、未来槽位外推与缺口槽位。 */
import { describe, expect, it } from 'vitest'

import { createIdentityBarSlots, resolveBarSlots } from '../barSlots'
import { logicalIndexToScreenX } from '../logicalIndexToScreenX'

const identity = createIdentityBarSlots(10)

describe('logicalIndexToScreenX', () => {
  it.each([
    {
      name: 'future slot 复用封口帧中心步长',
      input: { index: 8, visibleRange: { start: 5, end: 7 }, centers: [20, 35], scrollLeft: 10, dpr: 1, fallbackStep: 12, slots: identity },
      expected: 55,
    },
    {
      name: '单中心点时使用 fallback step',
      input: { index: 4, visibleRange: { start: 1, end: 2 }, centers: [20], scrollLeft: 5, dpr: 1, fallbackStep: 12, slots: identity },
      expected: 51,
    },
    {
      name: '未来槽位使用尾部帧步长',
      input: { index: 3, visibleRange: { start: 0, end: 3 }, centers: [8, 37, 137], scrollLeft: 0, dpr: 1, fallbackStep: 12, slots: identity },
      expected: 237,
    },
    {
      name: '封口中心使用同一物理像素投影',
      input: { index: 1, visibleRange: { start: 1, end: 2 }, centers: [20.8], scrollLeft: 0.6, dpr: 1.25, fallbackStep: 12, slots: identity },
      expected: 20,
    },
  ])('$name', ({ input, expected }) => {
    expect(logicalIndexToScreenX(input)).toBe(expected)
  })

  it('网格回退按槽位映射投影，隐藏空档时一槽一根', () => {
    // 第 4 根与第 5 根之间跨一个休市小时：隐藏空档后仍占一槽。
    const bars = [0, 1, 2, 3, 4, 6].map((hour) => ({ timestamp: hour * 3_600_000 }))
    const slots = resolveBarSlots(bars)
    const input = {
      visibleRange: { start: 0, end: 2 },
      centers: [0, 10],
      scrollLeft: 0,
      dpr: 1,
      fallbackStep: 10,
      grid: { origin: 0, step: 10 },
      slots,
    }
    expect(logicalIndexToScreenX({ ...input, index: 5 })).toBe(50)
    expect(logicalIndexToScreenX({ ...input, index: 6 })).toBe(60)
  })
})
