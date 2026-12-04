/**
 * 序列时间投影：时间戳 ↔ 连续逻辑槽位的唯一实现。
 *
 * 逻辑槽位按数据索引折算：相邻间隔不超过一个周期的 bar 占一槽，休市与丢页产生的
 * 长间隔封顶占位（与槽位映射同一份前缀和）。时间轴刻度、帧坐标与十字线共用这一份
 * 换算，因此留白槽位与真实行情不会出现两套坐标。
 */

import { MAX_GAP_SLOTS, resolveBarSlotPrefix } from '../../geometry/barSlots.js'
import type { TimeProjection } from '../types.js'

export { resolveSeriesInterval } from './cadence.js'

/** 有限的坐标值才可以离开坐标边界。 */
function finite(value: number): number | null {
  return Number.isFinite(value) ? value : null
}

/**
 * 用一份序列快照构造时间投影。
 *
 * @param data 行情序列；槽位前缀和按首尾时间与长度缓存
 * @param maxGapSlots 单次缺口最多占用的槽位；必须与横向槽位映射使用同一上限
 * @returns 只读投影；刻度枚举与坐标服务共享同一份外推规则
 */
export function createSeriesTimeProjection(
  data: ReadonlyArray<{ timestamp: number }>,
  maxGapSlots: number = MAX_GAP_SLOTS,
): TimeProjection {
  const { prefix, interval } = resolveBarSlotPrefix(data, maxGapSlots)
  const count = data.length
  const lastIndex = count - 1
  const lastSlot = count === 0 ? -1 : prefix[count - 1]!
  const firstTime = data[0]?.timestamp
  const lastTime = data[lastIndex]?.timestamp

  /** 时间 → 连续槽位；真实行情之间按槽位插值，两端按常规槽距外推。 */
  function timeToLogical(timestamp: number): number | null {
    if (!Number.isFinite(timestamp) || firstTime === undefined || lastTime === undefined)
      return null
    if (timestamp < firstTime) return interval > 0 ? finite((timestamp - firstTime) / interval) : null
    if (timestamp > lastTime) {
      if (!(interval > 0)) return null
      return finite(lastSlot + (timestamp - lastTime) / interval)
    }
    let low = 0
    let high = lastIndex
    while (low <= high) {
      const middle = (low + high) >> 1
      const value = data[middle]!.timestamp
      if (value === timestamp) return prefix[middle]!
      if (value < timestamp) low = middle + 1
      else high = middle - 1
    }
    const lower = Math.max(0, low - 1)
    const start = data[lower]!.timestamp
    const end = data[lower + 1]!.timestamp
    if (!(end > start)) return null
    const share = (timestamp - start) / (end - start)
    return finite(prefix[lower]! + share * (prefix[lower + 1]! - prefix[lower]!))
  }

  /** 连续槽位 → 时间；真实行情之间按槽位插值，两端按常规槽距外推。 */
  function logicalToTime(index: number): number | null {
    if (!Number.isFinite(index) || firstTime === undefined || lastTime === undefined) return null
    if (index < 0) return interval > 0 ? finite(firstTime + index * interval) : null
    if (index > lastSlot) return interval > 0 ? finite(lastTime + (index - lastSlot) * interval) : null
    let low = 0
    let high = lastIndex
    while (low < high) {
      const middle = (low + high + 1) >> 1
      if (prefix[middle]! <= index) low = middle
      else high = middle - 1
    }
    if (prefix[low] === index) return data[low]!.timestamp
    const start = data[low]!.timestamp
    const end = data[low + 1]!.timestamp
    if (!(end > start)) return null
    const share = (index - prefix[low]!) / (prefix[low + 1]! - prefix[low]!)
    return finite(start + (end - start) * share)
  }

  return Object.freeze({ timeToLogical, logicalToTime })
}
