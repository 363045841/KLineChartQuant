/**
 * 单帧坐标服务：时间是唯一事实，槽位、数据索引与像素都是当前帧的投影。
 *
 * 横轴有两种语义：槽位是连续坐标（缺口按上限占位），数据索引只用于读取行情。
 * 对外分别暴露 `slotToX` 与 `indexToX`，调用方按参数含义选择，不能互相顶替。
 *
 * 时间换算委托给 Foundation 的序列时间投影，像素换算只在这里；数据两端的留白
 * 与真实行情因此共用同一套外推规则。
 */

import { logicalIndexToScreenX } from '@/engine/viewport/logicalIndexToScreenX.js'
import { createKLineSlotGrid, slotWorldX } from '@/engine/viewport/slotGrid.js'
import type { BarSlots } from '@/foundation/geometry/barSlots.js'
import type { FrameCoordinates } from '@/foundation/geometry/frameCoordinates.js'
import { createSeriesTimeProjection, resolveSeriesInterval } from '@/foundation/time/index.js'
import { type ChartDataView, ChartDataViewId } from '@/foundation/types/chartView.js'
import { worldXToScreenX } from '@/foundation/utils/pixelAlign.js'

/** 构造帧坐标所需的快照；所有字段都来自同一帧，不持有可变引用。 */
export interface FrameCoordinateInput {
  readonly data: ReadonlyArray<{ timestamp: number }>
  readonly range: { readonly start: number; readonly end: number }
  readonly kLineCenters: ReadonlyArray<number>
  /** 数据索引 ↔ 逻辑槽位映射；缺口按封顶槽位占位，无缺口时恒等。 */
  readonly slots: BarSlots
  readonly scrollLeft: number
  readonly dpr: number
  readonly kWidth: number
  readonly kGap: number
  readonly dataView: ChartDataView
  readonly priceAxis: {
    priceToY(price: number): number
    yToPrice(price: number): number
  }
}

/** 有限的坐标值才可以离开坐标边界。 */
function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null
}

/**
 * 用一帧快照构造坐标服务。
 *
 * @param input 本帧数据、可见范围、中心点、槽位映射、滚动与 Pane 价格轴
 * @returns 只读坐标服务；同一帧的绘图、命中与时间轴共用同一个实例
 */
export function createFrameCoordinates(input: FrameCoordinateInput): FrameCoordinates {
  const { data, range, kLineCenters, slots, scrollLeft, dpr, kWidth, kGap, dataView, priceAxis } =
    input
  // 时间投影必须与横向槽位映射共用同一缺口上限，否则刻度与中心点会分属两套坐标。
  const time = createSeriesTimeProjection(data, slots.maxGapSlots)
  const grid =
    dataView === ChartDataViewId.KLine ? createKLineSlotGrid(kWidth, kGap, dpr) : undefined

  /** 数据索引 → Pane 局部横坐标；优先用封存中心点，纯留白视口退回槽位网格。 */
  function indexToX(index: number): number | null {
    if (!Number.isFinite(index)) return null
    if (kLineCenters.length === 0)
      return grid === undefined
        ? null
        : finite(worldXToScreenX(slotWorldX(grid, slots.slotOfIndex(index)), scrollLeft, dpr))
    return logicalIndexToScreenX({
      index,
      visibleRange: range,
      centers: kLineCenters,
      scrollLeft,
      dpr,
      fallbackStep: kWidth + kGap,
      grid,
      slots,
    })
  }

  /** 连续槽位 → Pane 局部横坐标；缺口留白由槽位网格表达。 */
  function slotToX(slot: number): number | null {
    if (!Number.isFinite(slot)) return null
    if (grid) return finite(worldXToScreenX(slotWorldX(grid, slot), scrollLeft, dpr))
    return indexToX(slots.indexAtSlot(slot))
  }

  /** 视口外的索引按同一条网格或边缘中心步长反算，与投影互为逆运算。 */
  function extrapolateIndex(x: number, fromRight: boolean): number | null {
    // 视口外只有槽位是连续的：先回到槽位，再由映射换算成数据索引。
    if (grid) return finite(slots.indexAtSlot((x + scrollLeft - grid.origin) / grid.step))
    const edgeIndex = fromRight ? range.start + kLineCenters.length - 1 : range.start
    const edgeX = indexToX(edgeIndex)
    const edgeCenter = fromRight ? kLineCenters[kLineCenters.length - 1] : kLineCenters[0]
    const neighbor = fromRight ? kLineCenters[kLineCenters.length - 2] : kLineCenters[1]
    if (edgeX === null || edgeCenter === undefined) return null
    const step = neighbor === undefined ? kWidth + kGap : Math.abs(edgeCenter - neighbor)
    return step > 0 ? finite(edgeIndex + (x - edgeX) / step) : null
  }

  /** 实际显示的相邻中心之间反算，保留大周期内的分数位置。 */
  function xToIndex(x: number): number | null {
    if (!Number.isFinite(x)) return null
    if (kLineCenters.length === 0)
      return grid === undefined
        ? null
        : finite(slots.indexAtSlot((x + scrollLeft - grid.origin) / grid.step))
    const start = range.start
    const end = start + kLineCenters.length - 1
    const startX = indexToX(start)
    const endX = indexToX(end)
    if (startX === null || endX === null) return null
    const left = Math.min(startX, endX)
    const right = Math.max(startX, endX)
    if (x < left) return extrapolateIndex(x, false)
    if (x > right) return extrapolateIndex(x, true)
    let low = start
    let high = end
    while (low <= high) {
      const middle = (low + high) >> 1
      const center = indexToX(middle)
      if (center === null) return null
      if (center === x) return middle
      if (center < x) low = middle + 1
      else high = middle - 1
    }
    const lower = low - 1
    const first = indexToX(lower)
    const second = indexToX(lower + 1)
    return first === null || second === null || second <= first
      ? null
      : finite(lower + (x - first) / (second - first))
  }

  /**
   * Pane 局部横坐标 → 连续槽位；指针吸附时由调用方取整。
   *
   * 与 `slotToX` 共用同一条数据索引映射，而不是直接读网格：中心点缺失时
   * （纯留白视口或坐标不可用）必须与正向投影一样返回空，不能凭空给出位置。
   */
  function xToSlot(x: number): number | null {
    if (!Number.isFinite(x)) return null
    const index = xToIndex(x)
    return index === null ? null : slots.slotOfIndex(index)
  }

  return Object.freeze({
    seriesInterval: resolveSeriesInterval(data),
    timeToSlot: (timestamp: number) => time.timeToSlot(timestamp),
    slotToTime: (slot: number) => time.slotToTime(slot),
    slotOfIndex: (index: number) => slots.slotOfIndex(index),
    indexAtSlot: (slot: number) => slots.indexAtSlot(slot),
    nearestIndexAtSlot: (slot: number) => slots.nearestIndexAtSlot(slot),
    indexToX,
    slotToX,
    xToIndex,
    xToSlot,
    priceToY: (price: number) => finite(priceAxis.priceToY(price)),
    yToPrice: (price: number) => finite(priceAxis.yToPrice(price)),
  })
}
