/**
 * PaneInfo 只读包装实现
 *
 * 设计决策：
 * - 使用 Readonly<T> 类型标注而非 Object.freeze，避免热路径上的运行时开销
 * - 轴通过身份读取；Pane 不再提供“唯一那一根轴”的隐式入口
 * - axes 由框架派生，插件只读
 */

import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { PaneAxisInfo, PaneCapabilities, PaneInfo } from '../types.js'

type AxisLike = PaneAxisInfo

/** 把一条轴包装成只读视图。 */
function wrapAxis(axis: AxisLike): PaneAxisInfo {
  return {
    priceToY: (price) => axis.priceToY(price),
    yToPrice: (y) => axis.yToPrice(y),
    getContentTop: () => axis.getContentTop(),
    getContentBottom: () => axis.getContentBottom(),
    getContentHeight: () => axis.getContentHeight(),
    getDisplayRange: (baseRange) => axis.getDisplayRange(baseRange),
    getScaleType: () => axis.getScaleType(),
    isLogScale: () => axis.isLogScale(),
    getBasePrice: () => axis.getBasePrice(),
    toPercent: (price) => axis.toPercent(price),
    fromPercent: (pct) => axis.fromPercent(pct),
    getDisplayPercentRange: () => axis.getDisplayPercentRange(),
  }
}

/** 把运行时 Pane 投影成插件可见的只读 PaneInfo。 */
export function wrapPaneInfo(pane: {
  id: string
  capabilities: PaneCapabilities
  top: number
  height: number
  primaryAxisId: string | null
  axes: ReadonlyArray<{ readonly axisId: string; readonly yAxis: AxisLike }>
  objectAxis(objectId: string): string | null
}): Readonly<PaneInfo> {
  const axes = pane.axes.map((axis) => ({
    axisId: axis.axisId,
    yAxis: wrapAxis(axis.yAxis),
  }))
  const byId = new Map(axes.map((axis) => [axis.axisId, axis.yAxis]))
  return {
    id: pane.id,
    capabilities: { ...pane.capabilities },
    top: pane.top,
    height: pane.height,
    primaryAxisId: pane.primaryAxisId,
    axes,
    axis: (axisId) => {
      const axis = byId.get(axisId)
      if (!axis)
        throw new KLineChartError(
          GENERIC_ERROR_CODES.NOT_REGISTERED,
          `Pane ${pane.id} 中不存在轴 ${axisId}`,
        )
      return axis
    },
    objectAxis: (objectId) => pane.objectAxis(objectId),
  }
}
