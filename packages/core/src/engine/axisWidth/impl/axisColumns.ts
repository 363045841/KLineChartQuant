/**
 * 轴列几何：把同一侧轴带的逐轴宽度展开成列。
 *
 * 列几何是绘制、命中与宿主控件区的唯一来源，因此列宽之和必须恒等于该侧
 * 轴带已提交的宽度；差额并入该侧第一列。
 */
import type { AxisSide } from '../../pane/axisGroups.js'
import type { PaneAxisColumn } from '../../pane/types.js'

/**
 * 生成单侧轴列几何。
 *
 * @param axisIds 该侧的轴列顺序
 * @param widthByAxis 逐轴标签宽度
 * @param committedWidth 该侧轴带已提交宽度
 * @param side 轴带显示侧
 * @returns 列几何；`left` 相对该侧轴带
 */
export function layoutSideAxisColumns(
  axisIds: ReadonlyArray<string>,
  widthByAxis: Readonly<Record<string, number>>,
  committedWidth: number,
  side: AxisSide,
): PaneAxisColumn[] {
  const widths = axisIds.map((axisId) => widthByAxis[axisId] ?? 0)
  const total = widths.reduce((sum, width) => sum + width, 0)
  const deficit = Math.max(0, committedWidth - total)
  let left = 0
  return axisIds.map((axisId, index) => {
    const width = widths[index]! + (index === 0 ? deficit : 0)
    const column: PaneAxisColumn = { axisId, side, left, width }
    left += width
    return column
  })
}
