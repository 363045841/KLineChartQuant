/**
 * 图表轴布局快照的唯一构造与比较实现：从已提交 Pane 几何、轴宽与时间轴高度派生。
 */
import type { PaneGeometry } from '../../pane/types.js'
import type { ChartAxisBand, ChartAxisLayout } from '../types.js'

/**
 * 创建空轴布局快照；controller 初始化阶段即持有真实时间轴高度，避免 UI 再读取独立配置。
 *
 * @param timeAxisHeight - 底部时间轴高度（CSS 像素）
 * @returns 冻结的空轴布局快照
 */
export function createEmptyChartAxisLayout(timeAxisHeight: number): ChartAxisLayout {
  return Object.freeze({
    leftWidth: 0,
    rightWidth: 0,
    timeAxisHeight,
    bands: Object.freeze([]),
  })
}

/**
 * 从 Core 已提交的 Pane 几何及轴宽生成完整轴布局快照。
 *
 * 左侧每条 Pane 轴列占据对应 Pane 高度；右侧最后一条轴列不拉伸到宿主底，
 * 而是生成一条与底部时间轴同高的 corner 带，确保设置入口与时间轴共用同一矩形。
 *
 * @param panes - 已提交的可见 Pane 几何
 * @param bottomAxisHeight - 底部时间轴高度
 * @param leftWidth - 已提交的左侧轴宿主宽度
 * @param rightWidth - 已提交的右侧轴宿主宽度
 * @returns 冻结的完整轴布局快照
 */
export function createChartAxisLayout(
  panes: ReadonlyArray<PaneGeometry>,
  bottomAxisHeight: number,
  leftWidth: number,
  rightWidth: number,
): ChartAxisLayout {
  const bands: ChartAxisBand[] = []
  let lastRight: ChartAxisBand | null = null
  const timeAxisHeight = Math.max(0, bottomAxisHeight)

  for (const pane of panes) {
    const left = pane.axisColumns.filter((column) => column.side === 'left')
    if (left.length > 0) {
      bands.push(
        Object.freeze({
          key: `left-${pane.id}`,
          kind: 'pane',
          side: 'left',
          top: pane.top,
          height: pane.height,
          columns: Object.freeze(left.map((column) => Object.freeze({ ...column }))),
        }),
      )
    }
    const right = pane.axisColumns.filter((column) => column.side === 'right')
    if (right.length > 0) {
      if (lastRight !== null) bands.push(lastRight)
      lastRight = Object.freeze({
        key: `right-${pane.id}`,
        kind: 'pane',
        side: 'right',
        top: pane.top,
        height: pane.height,
        columns: Object.freeze(right.map((column) => Object.freeze({ ...column }))),
      })
    }
  }

  if (lastRight !== null) {
    if (timeAxisHeight <= 0) {
      bands.push(lastRight)
    } else {
      const plotBottom = panes.reduce((bottom, pane) => Math.max(bottom, pane.top + pane.height), 0)
      bands.push(
        Object.freeze({
          ...lastRight,
          key: `corner-${lastRight.key}`,
          kind: 'corner',
          top: plotBottom,
          height: timeAxisHeight,
        }),
      )
    }
  }

  return Object.freeze({
    leftWidth,
    rightWidth,
    timeAxisHeight,
    bands: Object.freeze(bands),
  })
}

/**
 * 比较两份轴布局快照内容是否一致，避免每帧无变化时向 UI 发出通知。
 *
 * @param previous - 上一份快照
 * @param next - 新快照
 * @returns 几何内容是否完全相同
 */
export function chartAxisLayoutEqual(
  previous: ChartAxisLayout,
  next: ChartAxisLayout,
): boolean {
  if (
    previous.leftWidth !== next.leftWidth ||
    previous.rightWidth !== next.rightWidth ||
    previous.timeAxisHeight !== next.timeAxisHeight ||
    previous.bands.length !== next.bands.length
  ) {
    return false
  }
  return previous.bands.every((band, index) => {
    const target = next.bands[index]!
    return (
      band.key === target.key &&
      band.kind === target.kind &&
      band.side === target.side &&
      band.top === target.top &&
      band.height === target.height &&
      band.columns.length === target.columns.length &&
      band.columns.every((column, columnIndex) => {
        const expected = target.columns[columnIndex]!
        return (
          column.axisId === expected.axisId &&
          column.side === expected.side &&
          column.left === expected.left &&
          column.width === expected.width
        )
      })
    )
  })
}

/**
 * 冻结轴布局快照及其嵌套结构，供状态仓库按不可变值提交。
 *
 * @param layout - 待冻结快照
 * @returns 冻结后的快照
 */
export function freezeChartAxisLayout(layout: ChartAxisLayout): ChartAxisLayout {
  return Object.freeze({
    leftWidth: layout.leftWidth,
    rightWidth: layout.rightWidth,
    timeAxisHeight: layout.timeAxisHeight,
    bands: Object.freeze(
      layout.bands.map((band) =>
        Object.freeze({
          ...band,
          columns: Object.freeze(band.columns.map((column) => Object.freeze({ ...column }))),
        }),
      ),
    ),
  })
}
