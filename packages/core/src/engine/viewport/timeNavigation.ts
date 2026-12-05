/** 视口时间区间 ↔ 时间窗口：槽位窗口与数据索引之间的唯一换算点。 */
import type { ScaleXSnapshot } from '../scale/index.js'
import { resolveBarSlots } from './barSlots.js'
import {
  indexAtOrAfter,
  indexAtOrBefore,
  resolveWindowFrame,
  type WindowFrameInput,
} from './rangePreset.js'
import { captureRange, type SeriesViewportSnapshot } from './viewMemory/index.js'

type Timestamped = Readonly<{ timestamp: number }>

/**
 * 舍弃绘图缓冲区，读取视口实际覆盖的首尾时间。
 *
 * @param view 当前横向投影；槽位映射与网格同代
 * @param bars 已加载行情（升序）
 * @returns 首尾真实 bar 的时间区间；几何无效时返回 null
 */
export function visibleTimeRange(
  view: ScaleXSnapshot,
  bars: readonly Timestamped[],
): SeriesViewportSnapshot | null {
  if (!(view.viewportWidth > 0 && view.grid.step > 0)) return null
  const left = (view.scroll - view.grid.origin) / view.grid.step
  const right = left + view.viewportWidth / view.grid.step
  // 槽位窗口先换算成数据索引，缺口区不会伪造出一根不存在的 bar。
  return captureRange(bars, {
    start: view.slots.indexAtOrAfterSlot(Math.ceil(left - 0.5)),
    end: view.slots.indexAtOrBeforeSlot(Math.floor(right + 0.5)) + 1,
  })
}

/**
 * 将时间目标投影为当前尺寸下的一次导航提交。
 *
 * @param bars 已加载行情（升序）
 * @param fromTime 窗口起始时间
 * @param toTime 窗口结束时间
 * @param geometry 与数据无关的帧几何
 * @returns 帧目标；窗口不落在已加载数据上时为 null
 */
export function projectTimeRange(
  bars: readonly Timestamped[],
  fromTime: number,
  toTime: number,
  geometry: Omit<WindowFrameInput, 'startSlot' | 'slotCount'> & {
    readonly maxGapSlots: number
  },
) {
  if (!Number.isFinite(fromTime) || !Number.isFinite(toTime) || toTime < fromTime) return null
  const start = indexAtOrAfter(bars, fromTime)
  const end = indexAtOrBefore(bars, toTime)
  if (start === null || end === null || end < start) return null
  // 窗口根数按槽位计算：窗口内的休市缺口会占掉留白宽度。
  const slots = resolveBarSlots(bars, geometry.maxGapSlots)
  const startSlot = slots.slotOfIndex(start)
  return resolveWindowFrame({
    ...geometry,
    startSlot,
    slotCount: slots.slotOfIndex(end) - startSlot + 1,
  })
}
