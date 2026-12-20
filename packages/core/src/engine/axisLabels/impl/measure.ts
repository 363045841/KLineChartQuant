/** 值轴标签的文本解析与轴宽估算：布局、绘制与轴宽共用同一份文本行。 */

import type { ValueAxisLabel, ValueAxisProjection } from '../types.js'
import { AXIS_LABEL_FONT_SIZE, AXIS_LABEL_SIDE_PADDING } from './metrics.js'
import { measureAxisText } from './text.js'

/**
 * 解析值标签的文本行：主行取投影格式化结果，有附注时追加第二行。
 *
 * @param label 值标签
 * @param projection 所属列的投影
 * @returns 单行或两行文本
 */
export function resolveValueLabelLines(
  label: ValueAxisLabel,
  projection: ValueAxisProjection,
): readonly string[] {
  const text = projection.textFor(label.value, label.format)
  return label.note === undefined ? [text] : [text, label.note]
}

/**
 * 估算一条值轴列所需的宽度。
 *
 * @param labels 该列的全部标签
 * @param projection 该列的投影，用于把值格式化为文本
 * @returns 所需列宽（逻辑像素）
 */
export function measureAxisLabels(
  labels: readonly ValueAxisLabel[],
  projection: ValueAxisProjection,
): number {
  let widest = 0
  for (const label of labels) {
    for (const line of resolveValueLabelLines(label, projection)) {
      widest = Math.max(widest, measureAxisText(line, AXIS_LABEL_FONT_SIZE))
    }
  }
  return Math.ceil(widest + AXIS_LABEL_SIDE_PADDING)
}
