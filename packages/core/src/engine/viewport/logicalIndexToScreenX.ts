/** 将逻辑索引按当前帧封存的中心点投影为屏幕 X 坐标。 */

import type { BarSlots } from '../../foundation/geometry/barSlots.js'
import { type SlotGrid, slotWorldX } from '../../foundation/geometry/slotGrid.js'
import { worldXToScreenX } from '../../foundation/utils/pixelAlign.js'

export interface LogicalIndexScreenXInput {
  readonly index: number
  readonly visibleRange: { readonly start: number; readonly end: number }
  readonly centers: ReadonlyArray<number>
  readonly scrollLeft: number
  readonly dpr: number
  /** 仅有一个中心点时使用的逻辑槽位步长。 */
  readonly fallbackStep: number
  /** K 线保留理想网格供任意索引投影；已对齐的相邻中心不能用来推断统一槽距。 */
  readonly grid?: SlotGrid
  /** 数据索引 ↔ 槽位映射；缺口按封顶槽位占位，无缺口时恒等。 */
  readonly slots?: BarSlots
}

/**
 * 将连续逻辑坐标投影为当前视口的屏幕 X；整数表示 bar，分数表示槽位间的位置。
 *
 * 可见范围外的索引按当前帧第一个中心点及槽位步长线性外推，确保未来槽位、
 * 渲染、命中与拖拽共享同一坐标语义。
 */
export function logicalIndexToScreenX(input: LogicalIndexScreenXInput): number | null {
  const { index, visibleRange, centers, scrollLeft, dpr, fallbackStep } = input
  if (!Number.isFinite(index) || centers.length === 0) return null

  const center = centers[index - visibleRange.start]
  if (Number.isFinite(center)) return worldXToScreenX(center, scrollLeft, dpr)

  const offset = index - visibleRange.start
  const lower = Math.floor(offset)
  if (lower >= 0 && lower + 1 < centers.length) {
    const left = centers[lower]!
    const right = centers[lower + 1]!
    return worldXToScreenX(left + (right - left) * (offset - lower), scrollLeft, dpr)
  }

  if (input.grid && input.slots)
    return worldXToScreenX(slotWorldX(input.grid, input.slots.slotOfIndex(index)), scrollLeft, dpr)
  if (input.grid) return worldXToScreenX(slotWorldX(input.grid, index), scrollLeft, dpr)

  const step =
    centers.length >= 2
      ? index < visibleRange.start
        ? centers[1]! - centers[0]!
        : centers[centers.length - 1]! - centers[centers.length - 2]!
      : fallbackStep
  if (!Number.isFinite(step) || step === 0) return null
  const originIndex = index < visibleRange.start ? visibleRange.start : visibleRange.end - 1
  const originCenter = index < visibleRange.start ? centers[0]! : centers[centers.length - 1]!
  return worldXToScreenX(originCenter + (index - originIndex) * step, scrollLeft, dpr)
}
