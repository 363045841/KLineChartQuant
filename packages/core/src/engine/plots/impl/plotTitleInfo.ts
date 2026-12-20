/** Plot 图例投影：从绘图数据直接读取当前点、标签和颜色。 */

import { Format, isOhlcPlot, plotPointAt } from '@363045841yyt/klinechart-plot-contracts'
import type { GetTitleInfoFn } from '@/engine/renderers/Indicator/types.js'
import { formatPlotValue } from './plotValueFormat.js'
import { isPlotRenderState } from './readPlotState.js'

/**
 * 普通指标共用图例取值逻辑，不再读取各自的计算结果字段。
 * 点色与数值格式已在产出时物化，图例只读 `plot.data[index]`。
 * @param name 指标显示名
 * @param priceValues 指标是否绘制在价格轴上；为 true 时缺省 format 的数值按品种价格精度展示
 */
export function createPlotTitleInfo(name: string, priceValues = false): GetTitleInfoFn {
  return (_data, index, params, reader, instanceId, _paneId, _colors, priceDecimals) => {
    if (index === null) return null
    const state = reader.get(instanceId)
    if (!isPlotRenderState(state)) return null
    const values = state.plots
      .filter((plot) => plot.visible)
      .flatMap((plot) => {
        if (isOhlcPlot(plot)) {
          const point = plotPointAt(plot, index)
          if (!point) return []
          // OHLC 的实体、边框、影线是三个部件，取第一个可见部件作为图例色。
          const color = point.color ?? point.borderColor ?? point.wickColor
          if (color === null) return []
          return [
            { label: `${plot.label} O`, value: point.open, color },
            { label: `${plot.label} H`, value: point.high, color },
            { label: `${plot.label} L`, value: point.low, color },
            { label: `${plot.label} C`, value: point.close, color },
          ]
        }
        const point = plotPointAt(plot, index)
        if (!point || !Number.isFinite(point.value)) return []
        const format = plot.format ?? (priceValues ? Format.price : undefined)
        return [
          {
            label: plot.label,
            value: point.value,
            color: point.color,
            ...(format === undefined
              ? {}
              : { formattedValue: formatPlotValue(format, point.value, priceDecimals) }),
          },
        ]
      })
    if (values.length === 0) return null
    return {
      name,
      params: Object.values(params).filter(
        (value) => typeof value === 'number' || typeof value === 'string',
      ),
      values,
    }
  }
}
