/** 轴宽估算：把本帧各轴的标签宽度需求换算成列宽，不做跨帧缓存。 */

import type { AxisWidthFrame, AxisWidths } from '../types.js'

/**
 * 轴带最小宽度：配置的轴宽加上价格标签宽度。
 *
 * 布局提交与 PaneRenderer 首帧占位共用这一条公式，避免两处各算一遍。
 *
 * @param axisWidth 配置的轴带宽度
 * @param labelWidth 价格标签宽度
 */
export function resolveAxisBandFloor(axisWidth: number, labelWidth: number): number {
  return axisWidth + labelWidth
}

/**
 * 解析单侧轴宽：已提交宽度只能被更宽的需求推开，不会自行收缩。
 *
 * 轴宽是布局属性，缩放、平移、悬停期间保持稳定；否则绘图区宽度会在运动途中
 * 改变，坐标轴与绘图区右缘跟着跳动。只有布局变化后传入 committed=null 才重新评估。
 *
 * @param floor 轴宽下限
 * @param requested 本帧标签需要的宽度
 * @param committed 已提交宽度；null 表示重新评估
 */
export function resolveAxisWidth(
  floor: number,
  requested: number,
  committed: number | null,
): number {
  return Math.max(floor, requested, committed ?? 0)
}

/**
 * 输入本帧各轴的标签宽度需求，返回左右侧所需宽度与逐列宽度。
 *
 * 标签每帧全量收集，因此这里也不需要跨帧缓存；宽度稳定性由调用方的
 * `resolveAxisWidth` 提交规则保证。
 *
 * @param frame 本帧轴宽度需求
 */
export function estimateAxisWidths(frame: AxisWidthFrame): AxisWidths {
  const byAxis: Record<string, number> = {}
  const byPane = new Map<string, { left: number; right: number }>()
  for (const axis of frame.axes) {
    const width = Math.max(axis.staticWidth, axis.overlayWidth)
    byAxis[axis.axisId] = width
    const bucket = byPane.get(axis.paneId) ?? { left: 0, right: 0 }
    bucket[axis.side] += width
    byPane.set(axis.paneId, bucket)
  }
  // 窗格垂直排列，单侧只需要容纳最宽的一个窗格，不能跨窗格累加。
  let left = 0
  let right = 0
  for (const pane of byPane.values()) {
    left = Math.max(left, pane.left)
    right = Math.max(right, pane.right)
  }
  return { left, right, byAxis }
}
