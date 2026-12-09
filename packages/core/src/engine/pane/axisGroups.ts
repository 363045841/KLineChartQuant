/**
 * 轴身份与量纲组：轴属于 Pane，对象只声明绑到哪条轴。
 *
 * 轴身份只由 Pane 与量纲组决定，不存在对象稳定轴或全局价格轴特判。
 * 价格序列只是绑在 price 组上的普通对象；它的角色由轴能力表达。
 */

import type { ChartWorkspaceId } from '../../foundation/types/chartView.js'
import { ScaleType } from '../../foundation/types/scaleType.js'
import type { AxisConfig } from './axisTypes.js'

/** 价格量纲组：价格序列与主图指标共用。 */
export const AXIS_GROUP_PRICE = 'price'

/** Pane 没有数据对象时，绘图共享的轴组。 */
export const AXIS_GROUP_DRAWING = 'drawing'

/** 轴在 Pane 内的显示侧。 */
export const AXIS_SIDE = {
  Left: 'left',
  Right: 'right',
} as const

export type AxisSide = (typeof AXIS_SIDE)[keyof typeof AXIS_SIDE]

/**
 * 新建轴的完整配置。
 *
 * 默认值只在这里出现一次：轴创建时把完整配置写入状态，之后读取方不再查询默认值。
 * 分时价格轴以百分比为产品默认，用户改成线性后照配置渲染。
 *
 * @param workspaceId 轴所属工作区
 * @param groupKey 量纲组键
 * @returns 该轴的完整初始配置
 */
export function createAxisConfig(workspaceId: ChartWorkspaceId, groupKey: string): AxisConfig {
  const timesharePrice = workspaceId === 'timeshare' && groupKey === AXIS_GROUP_PRICE
  return Object.freeze({
    side: timesharePrice ? AXIS_SIDE.Left : AXIS_SIDE.Right,
    scale: Object.freeze(
      timesharePrice
        ? ({
            type: ScaleType.Percent,
            base: Object.freeze({ mode: 'auto' } as const),
          } as const)
        : ({ type: ScaleType.Linear } as const),
    ),
    range: Object.freeze({ mode: 'all' } as const),
  })
}

/** 指标定义的量纲组键；同一指标的实例在同一 Pane 内共用轴。 */
export function indicatorAxisGroupKey(indicatorId: string): string {
  return `indicator:${indicatorId}`
}

/**
 * 量纲组在某个 Pane 内的轴身份。
 *
 * @param paneId 轴所属 Pane
 * @param groupKey 量纲组键
 * @returns 轴身份
 */
export function axisGroupId(paneId: string, groupKey: string): string {
  return `axis:${paneId}:${groupKey}`
}

/** 价格序列的轴身份；由 Pane 与 price 组派生，不依赖渲染对象身份。 */
export function priceAxisId(paneId: string): string {
  return axisGroupId(paneId, AXIS_GROUP_PRICE)
}

/** 拆分轴身份；格式不合法时返回 null，消费方不猜测。 */
export function parseAxisId(axisId: string): { paneId: string; groupKey: string } | null {
  const prefix = 'axis:'
  if (!axisId.startsWith(prefix)) return null
  const rest = axisId.slice(prefix.length)
  const separator = rest.indexOf(':')
  if (separator <= 0 || separator === rest.length - 1) return null
  return { paneId: rest.slice(0, separator), groupKey: rest.slice(separator + 1) }
}
