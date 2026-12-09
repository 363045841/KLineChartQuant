/** 轴带布局：Pane 带子只覆盖绘图区，右侧时间轴角落单独成一条 corner 带。 */
import type { AxisSide } from '@363045841yyt/klinechart-core'
import type { PaneGeometry } from '@363045841yyt/klinechart-core/controllers'

/** 一个 Pane 轴带；columns 已按显示侧过滤。 */
export interface PaneAxisBand {
  readonly key: string
  readonly side: AxisSide
  readonly top: number
  readonly height: number
  readonly columns: PaneGeometry['axisColumns']
}

/**
 * 把已提交的 Pane 几何展开成轴带。
 *
 * 每条 Pane 带子的纵向范围只取该 Pane 的绘图区；右侧最后一条轴列不拉伸到宿主底，
 * 而是单独生成一条 corner 带子，占用底部时间轴右侧的那一格。
 *
 * @param panes 已提交的 Pane 几何
 * @param bottomAxisHeight 底部时间轴高度；为 0 时没有 corner 带子
 * @returns 左右轴带列表，右侧 corner 带子排在最后
 */
export function createPaneAxisBands(
  panes: ReadonlyArray<PaneGeometry>,
  bottomAxisHeight: number,
): ReadonlyArray<PaneAxisBand> {
  const bands: PaneAxisBand[] = []
  let lastRight: PaneAxisBand | null = null
  for (const pane of panes) {
    const left = pane.axisColumns.filter((column) => column.side === 'left')
    if (left.length > 0) {
      bands.push({
        key: `left-${pane.id}`,
        side: 'left',
        top: pane.top,
        height: pane.height,
        columns: left,
      })
    }
    const right = pane.axisColumns.filter((column) => column.side === 'right')
    if (right.length > 0) {
      if (lastRight !== null) bands.push(lastRight)
      lastRight = {
        key: `right-${pane.id}`,
        side: 'right',
        top: pane.top,
        height: pane.height,
        columns: right,
      }
    }
  }
  if (lastRight !== null) {
    if (bottomAxisHeight <= 0) {
      bands.push(lastRight)
      return bands
    }
    const plotBottom = panes.reduce((bottom, pane) => Math.max(bottom, pane.top + pane.height), 0)
    bands.push({
      ...lastRight,
      key: `corner-${lastRight.key}`,
      top: plotBottom,
      height: bottomAxisHeight,
    })
  }
  return bands
}
