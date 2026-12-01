/**
 * 指标输出标签：每个价格定位的可见 plot 在可见窗口内取最右侧有效值，参考线照常输出。
 *
 * 取值窗口是本帧 `range`（与 plot 绘制共用的同一份可见槽位），最新值离屏时
 * 标签因此跟随到窗口右端，而不是引用视图外的值。
 *
 * 轴归属来自对象绑定（对象 → 轴由 `PaneAxisSpec.objectIds` 唯一决定），
 * 来源不接收任何轴参数。
 */

import type { Plot, PlotPoint, ScalarPlot } from '@363045841yyt/klinechart-plot-contracts'
import { plotIndexEnd, plotPointAt } from '@363045841yyt/klinechart-plot-contracts'
import { isPlotRenderState } from '@/engine/plots/impl/readPlotState.js'
import type { VisibleRange } from '@/engine/viewport/viewport.js'
import type { AxisLabel, AxisLabelScope, AxisLabelSource } from '../types.js'

/** OHLC 与事件标记没有单一轴值，不产出轴标签。 */
function isAxisValuePlot(plot: Plot): plot is ScalarPlot {
  return (
    plot.kind !== 'candle' &&
    plot.kind !== 'bar' &&
    plot.kind !== 'shape' &&
    plot.kind !== 'char' &&
    plot.kind !== 'arrow'
  )
}

/**
 * 窗口内最右侧的有效点：从可见窗口右端向前跳过空值与 NaN，颜色取同一点的最终值。
 *
 * @param plot 价格定位的标量输出
 * @param range 本帧可见槽位窗口（start 含、end 不含）
 * @returns 有效点；窗口内没有有效值时为 null
 */
function lastPoint(plot: ScalarPlot, range: VisibleRange): PlotPoint | null {
  const end = Math.min(range.end, plotIndexEnd(plot))
  for (let index = end - 1; index >= Math.max(0, range.start); index--) {
    const point = plotPointAt(plot, index)
    if (point !== undefined && Number.isFinite(point.value)) return point
  }
  return null
}

export const indicatorOutputsSource: AxisLabelSource = {
  collect(scope: AxisLabelScope): readonly AxisLabel[] {
    const labels: AxisLabel[] = []
    for (const spec of scope.axes) {
      if (!spec.visible) continue
      for (const objectId of spec.objectIds) {
        const state = scope.indicatorState.get(objectId)
        if (!isPlotRenderState(state)) continue
        for (const plot of state.plots) {
          if (!plot.visible || !isAxisValuePlot(plot)) continue
          const point = lastPoint(plot, scope.visibleRange)
          if (point === null) continue
          labels.push({
            kind: 'value',
            axisId: spec.axisId,
            role: 'tag',
            value: point.value,
            format: plot.format,
            background: point.color,
          })
        }
        for (const guide of state.guides)
          labels.push({
            kind: 'value',
            axisId: spec.axisId,
            role: 'tag',
            value: guide.value,
            background: guide.color,
          })
      }
    }
    return labels
  },
}
