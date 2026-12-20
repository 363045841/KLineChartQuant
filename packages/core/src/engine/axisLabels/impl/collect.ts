/**
 * 轴标签收集：按值轴（每 Pane）与时间轴（整帧唯一）两条路径产出语义标签。
 *
 * 所有来源只提供轴值域里的值或已格式化文本；目标轴必须存在，不把无效标签转投其他轴。
 */

import type { Plot, PlotPoint, ScalarPlot } from '@363045841yyt/klinechart-plot-contracts'
import { plotIndexEnd, plotPointAt } from '@363045841yyt/klinechart-plot-contracts'
import { isPlotRenderState } from '@/engine/plots/impl/readPlotState.js'
import { getMarketSessionTimeFormatter } from '@/foundation/time/index.js'
import { isIntradayPeriod, isTimeSharePeriod } from '@/foundation/types/chartPeriod.js'
import { ChartDataViewId } from '@/foundation/types/chartView.js'
import { isKLineDataArray } from '@/foundation/types/price.js'
import {
  ASHARE_MARKET_SESSION,
  computeTimeShareTimeLabels,
  minuteOfDayToTimestamp,
  resolveTimestampSessionSlot,
} from '@/foundation/utils/timeShareAxisLabels.js'
import { GENERIC_ERROR_CODES, KLineChartError } from '../../../errors.js'
import type {
  AxisLabelsFrame,
  TimeAxisLabel,
  TimeAxisLabelInput,
  ValueAxisLabel,
  ValueAxisLabelInput,
} from '../types.js'
import { createAxisLabelsFrame } from './frame.js'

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
 * 可见窗口内最右侧的有效点：从窗口右端向前跳过空值与 NaN，颜色取同一点的最终值。
 *
 * @param plot 价格定位的标量输出
 * @param range 本帧可见槽位窗口（start 含、end 不含）
 * @returns 有效点；窗口内没有有效值时为 null
 */
function lastPoint(
  plot: ScalarPlot,
  range: { readonly start: number; readonly end: number },
): PlotPoint | null {
  const end = Math.min(range.end, plotIndexEnd(plot))
  for (let index = end - 1; index >= Math.max(0, range.start); index--) {
    const point = plotPointAt(plot, index)
    if (point !== undefined && Number.isFinite(point.value)) return point
  }
  return null
}

/** 刻度标签：直接消费帧内每轴算好的刻度。 */
function collectTicks(input: ValueAxisLabelInput): ValueAxisLabel[] {
  const labels: ValueAxisLabel[] = []
  for (const spec of input.axes) {
    if (!spec.visible) continue
    const ticks = input.axisTicks.get(spec.axisId)
    if (ticks === undefined) continue
    for (const tick of ticks)
      labels.push({ kind: 'value', axisId: spec.axisId, value: tick.value })
  }
  return labels
}

/** 指标输出标签：可见价格定位输出取窗口内最右侧有效值，参考线照常输出。 */
function collectIndicatorOutputs(input: ValueAxisLabelInput): ValueAxisLabel[] {
  const labels: ValueAxisLabel[] = []
  for (const spec of input.axes) {
    if (!spec.visible) continue
    for (const objectId of spec.objectIds) {
      const state = input.indicatorState.get(objectId)
      if (!isPlotRenderState(state)) continue
      for (const plot of state.plots) {
        if (!plot.visible || !isAxisValuePlot(plot)) continue
        const point = lastPoint(plot, input.visibleRange)
        if (point === null) continue
        labels.push({
          kind: 'value',
          axisId: spec.axisId,
          value: point.value,
          ...(plot.format === undefined ? {} : { format: plot.format }),
          background: point.color,
        })
      }
      for (const guide of state.guides)
        labels.push({
          kind: 'value',
          axisId: spec.axisId,
          value: guide.value,
          background: guide.color,
        })
    }
  }
  return labels
}

/** 十字线价签：活动 Pane 的每条可见轴各出一条，钉在指针价格上。 */
function collectCrosshair(input: ValueAxisLabelInput): ValueAxisLabel[] {
  if (!input.active || input.crosshairY === null) return []
  const labels: ValueAxisLabel[] = []
  for (const spec of input.axes) {
    if (!spec.visible) continue
    const axis = input.pane.axis(spec.axisId)
    // 十字线只在内容区内取价，视觉留白不参与。
    const localY = Math.max(
      axis.getContentTop(),
      Math.min(axis.getContentBottom(), input.crosshairY - input.pane.top),
    )
    labels.push({
      kind: 'value',
      axisId: spec.axisId,
      value: axis.yToPrice(localY),
      background: input.colors.crosshairBackground,
    })
  }
  return labels
}

/** 最新价标签：价签 + 收盘倒计时，颜色跟随涨跌，只在 K 线视图的价格序列轴上出现。 */
function collectLastPrice(input: ValueAxisLabelInput): ValueAxisLabel[] {
  if (input.dataView !== ChartDataViewId.KLine) return []
  const spec = input.axes.find((axis) => axis.isPriceSeries)
  if (!spec || !spec.visible) return []
  if (!isKLineDataArray(input.data)) return []
  const bars = input.data
  const last = bars[bars.length - 1]
  if (!last) return []
  // 涨跌以前收为基准；无前收（仅一根 K 线）时回退到当根开盘价。
  const baseline = bars[bars.length - 2]?.close ?? last.open
  const label: ValueAxisLabel = {
    kind: 'value',
    axisId: spec.axisId,
    value: last.close,
    background:
      last.close >= baseline ? input.colors.upBackground : input.colors.downBackground,
  }
  return [input.countdown === null ? label : { ...label, note: input.countdown }]
}

/** 单个 Pane 的全部值轴标签，按固定来源顺序拼接。 */
function collectValueLabels(input: ValueAxisLabelInput): readonly ValueAxisLabel[] {
  return [
    ...collectTicks(input),
    ...collectIndicatorOutputs(input),
    ...collectCrosshair(input),
    ...collectLastPrice(input),
    ...input.drawingLabels,
  ]
}

/** 固定槽位以最后一次出现的 K 线为准，建立槽位 → 数据下标索引。 */
function slotIndexToBarIndex(input: TimeAxisLabelInput): ReadonlyMap<number, number> {
  const market = input.marketSession ?? ASHARE_MARKET_SESSION
  const bySlot = new Map<number, number>()
  input.data.forEach((bar, index) => {
    const slot = resolveTimestampSessionSlot(bar.timestamp, market)
    if (slot !== null) bySlot.set(slot, index)
  })
  return bySlot
}

/** 交易日标签只显示月日。 */
function formatTradingDateLabel(tradingDate: string): string {
  return tradingDate.slice(5)
}

/** 时间轴刻度标签：五日按交易日、分时按市场时段、其余消费帧刻度。 */
function collectTimeTicks(input: TimeAxisLabelInput): TimeAxisLabel[] {
  const labels: TimeAxisLabel[] = []
  if (input.dataView === ChartDataViewId.FiveDayTimeShare && input.timeShareGeometry !== null) {
    for (const day of input.timeShareGeometry.days) {
      if (day.tradingDate === undefined) continue
      const index = input.worldXToLogical(day.labelX)
      if (index === null) continue
      labels.push({
        kind: 'time',
        index,
        text: formatTradingDateLabel(day.tradingDate),
      })
    }
    return labels
  }

  if (isTimeSharePeriod(input.period)) {
    const market = input.marketSession ?? ASHARE_MARKET_SESSION
    const baseTimestamp = input.data[0]?.timestamp
    if (baseTimestamp === undefined) return labels
    const bySlot = slotIndexToBarIndex(input)
    const formatter = getMarketSessionTimeFormatter(market.timeZone)
    const slots = computeTimeShareTimeLabels({
      axisWidth: input.timeAxisWidth,
      marketSession: market,
      minLabelSpacingPx: 56,
    })
    for (const slot of slots) {
      const index = bySlot.get(slot.slotIndex)
      if (index === undefined) continue
      const timestamp = minuteOfDayToTimestamp(baseTimestamp, slot.minuteOfDay, market.timeZone)
      labels.push({ kind: 'time', index, text: formatter.formatAxisTime(timestamp) })
    }
    return labels
  }

  for (const tick of input.timeTicks)
    labels.push({ kind: 'time', index: tick.index, text: tick.label, bold: tick.major })
  return labels
}

/**
 * 分时/普通 K 线共用的十字线时间文本。
 *
 * 分时走市场时段 HH:mm；日线以下补齐时分，其余周期只显示日期与周几。
 */
function formatCrosshairTime(input: TimeAxisLabelInput, timestamp: number): string {
  if (isTimeSharePeriod(input.period))
    return getMarketSessionTimeFormatter(
      (input.marketSession ?? ASHARE_MARKET_SESSION).timeZone,
    ).formatAxisTime(timestamp)
  return isIntradayPeriod(input.period)
    ? input.timeFormatter.formatDateTimeWithWeekday(timestamp)
    : input.timeFormatter.formatDateWithWeekday(timestamp)
}

/** 时间轴标签：刻度、绘图标签与十字线时间签。 */
function collectTimeLabels(input: TimeAxisLabelInput): readonly TimeAxisLabel[] {
  const labels: TimeAxisLabel[] = [...collectTimeTicks(input), ...input.drawingLabels]
  if (input.crosshairIndex === null) return labels
  const timestamp = input.logicalToTime(input.crosshairIndex)
  if (timestamp === null) return labels
  labels.push({
    kind: 'time',
    index: input.crosshairIndex,
    text: formatCrosshairTime(input, timestamp),
    background: input.crosshairBackground,
  })
  return labels
}

/**
 * 收集一帧全部轴标签。
 *
 * 值标签按轴身份分桶并校验目标轴存在；时间标签整帧唯一，无输入时为空。
 *
 * @param valueInputs 每个 Pane 的值轴标签输入
 * @param timeInput 时间轴标签输入；没有可绘制 Pane 时为 null
 * @returns 只读帧快照
 */
export function collectAxisLabels(
  valueInputs: readonly ValueAxisLabelInput[],
  timeInput: TimeAxisLabelInput | null,
): AxisLabelsFrame {
  const values = new Map<string, ValueAxisLabel[]>()
  for (const input of valueInputs) {
    const validAxisIds = new Set(input.pane.axes.map((axis) => axis.axisId))
    for (const label of collectValueLabels(input)) {
      if (!validAxisIds.has(label.axisId))
        throw new KLineChartError(
          GENERIC_ERROR_CODES.NOT_REGISTERED,
          `Pane ${input.pane.id} 中不存在标签目标轴 ${label.axisId}`,
        )
      const bucket = values.get(label.axisId)
      if (bucket) bucket.push(label)
      else values.set(label.axisId, [label])
    }
  }
  return createAxisLabelsFrame(values, timeInput === null ? [] : collectTimeLabels(timeInput))
}
