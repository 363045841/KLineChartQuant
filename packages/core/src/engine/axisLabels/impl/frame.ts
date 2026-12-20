/** 帧级轴标签聚合：值标签按轴身份分桶，时间标签整帧唯一。 */

import type { AxisLabelsFrame, TimeAxisLabel, ValueAxisLabel } from '../types.js'

/** 缺失轴与无标签共用同一实例，避免到处判空。 */
const NO_VALUE_LABELS: readonly ValueAxisLabel[] = Object.freeze([])

/**
 * 由分桶结果构造帧快照。
 *
 * @param values 轴身份 → 值标签列表
 * @param times 时间轴标签列表
 * @returns 只读帧快照
 */
export function createAxisLabelsFrame(
  values: ReadonlyMap<string, readonly ValueAxisLabel[]>,
  times: readonly TimeAxisLabel[],
): AxisLabelsFrame {
  return {
    values: (axisId) => values.get(axisId) ?? NO_VALUE_LABELS,
    times: () => times,
  }
}
