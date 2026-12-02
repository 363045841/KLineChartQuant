/** 两种执行后端共用的行情字段与绘图点转换；不依赖源码编译器。 */
import {
  DEFAULT_PLOT_COLOR,
  type AlertLineBinding,
  type MarkerPoint,
  type OhlcPlotDeclaration,
  type OhlcPlotPoint,
  type ScalarPlotDeclaration as PlotDeclaration,
  type PlotPoint,
  type ScriptRealtimeBar,
  type ScriptTimeContext,
  timeValue,
} from '@363045841yyt/klinechart-plot-contracts'
import { ScriptExecutionError } from '../../errors.js'
import type { Bar } from '../../contracts/input.js'

/** 行情字段的唯一读取映射，未知字段由调用方返回 NaN。 */
export const FIELD_READERS: Readonly<Record<string, (bar: Bar) => number>> = {
  open: (bar) => bar.open,
  high: (bar) => bar.high,
  low: (bar) => bar.low,
  close: (bar) => bar.close,
  volume: (bar) => bar.volume,
  time: (bar) => bar.time,
}

/** 收盘事件按该根 K 线最后一个有效时刻判定时段，避免传输延迟越过边界。 */
export function realtimeEventTime(realtime: ScriptRealtimeBar, context: ScriptTimeContext | undefined): number {
  if (!realtime.closed || !context) return realtime.time
  const closeTime = timeValue(context, 'close', context.period, realtime.barTime)
  return Math.min(realtime.time, closeTime - 1)
}

/**
 * 读取警报绑定；价格换算必须完整，避免图表拿到无法反算的参数。
 *
 * @param value 脚本传入的绑定对象
 * @returns 已冻结的绑定
 */
export function readAlertBinding(value: unknown): AlertLineBinding {
  if (value === null || typeof value !== 'object') {
    throw new ScriptExecutionError('run', 'alert.line 需要绑定对象')
  }
  const { input, basePrice, pricePerUnit, minExclusive, maxExclusive } = value as Record<string, unknown>
  if (typeof input !== 'string' || !input) {
    throw new ScriptExecutionError('run', 'alert.line 需要输入名称')
  }
  if (typeof basePrice !== 'number' || !Number.isFinite(basePrice) ||
    typeof pricePerUnit !== 'number' || !Number.isFinite(pricePerUnit) || pricePerUnit === 0) {
    throw new ScriptExecutionError('run', 'alert.line 需要有效的价格换算')
  }
  for (const bound of [minExclusive, maxExclusive]) {
    if (bound !== undefined && (typeof bound !== 'number' || !Number.isFinite(bound))) {
      throw new ScriptExecutionError('run', 'alert.line 的边界必须是有限数值')
    }
  }
  return Object.freeze({
    input,
    basePrice,
    pricePerUnit,
    ...(typeof minExclusive === 'number' ? { minExclusive } : {}),
    ...(typeof maxExclusive === 'number' ? { maxExclusive } : {}),
  })
}

/** 读取 plot.* 返回的绘图句柄名，警报绑定只接受真实绘图列。 */
export function readPlotName(value: unknown): string {
  if (value === null || typeof value !== 'object' || !('name' in value) ||
    typeof value.name !== 'string' || !value.name) {
    throw new ScriptExecutionError('run', 'alert.line 需要 plot 句柄')
  }
  return value.name
}

/**
 * 读取警报的结构化上下文；缺省返回空对象。
 *
 * @param value 脚本 alert() 的第二参
 * @returns 条件文案与触发价位；未提供的字段不出现
 */
export function readAlertContext(value: unknown): {
  readonly condition?: string
  readonly level?: number
} {
  if (value === undefined || value === null) return {}
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new ScriptExecutionError('run', 'alert 上下文需要对象')
  }
  const record = value as Record<string, unknown>
  const { condition, level } = record
  if (condition !== undefined && (typeof condition !== 'string' || condition.length === 0)) {
    throw new ScriptExecutionError('run', 'alert 上下文的 condition 需要非空字符串')
  }
  if (level !== undefined && (typeof level !== 'number' || !Number.isFinite(level))) {
    throw new ScriptExecutionError('run', 'alert 上下文的 level 需要有限数值')
  }
  return {
    ...(condition === undefined ? {} : { condition }),
    ...(level === undefined ? {} : { level }),
  }
}

/**
 * 把单根 bar 的绘图值转成最终点：颜色在这里物化，运行期模型不再有缺省色。
 *
 * @param declaration 当前 bar 的调用声明
 * @param value 数值；箭头按正负取方向色
 */
export function toPlotPoint(declaration: PlotDeclaration, value: number): PlotPoint | MarkerPoint {
  const fallback = declaration.color ?? DEFAULT_PLOT_COLOR
  const color =
    declaration.kind === 'arrow'
      ? ((value > 0 ? declaration.colorUp : declaration.colorDown) ?? fallback)
      : fallback
  // 标记点的文字色逐 bar 记录，缺省与图形同色。
  if (declaration.kind === 'shape' || declaration.kind === 'char')
    return { value, color, textColor: declaration.textColor ?? color }
  return { value, color }
}

/** 两种执行后端共享 OHLC 校验；任一缺值整根留空，极值按四个输入归一化。 */
export function toOhlcPlotPoint(
  declaration: OhlcPlotDeclaration,
  value: unknown,
): OhlcPlotPoint | undefined {
  if (
    value === null ||
    typeof value !== 'object' ||
    !('open' in value) ||
    !('high' in value) ||
    !('low' in value) ||
    !('close' in value)
  )
    throw new TypeError('OHLC 需要 open、high、low、close 四个价格')
  const { open, high, low, close } = value
  const prices = [open, high, low, close]
  if (prices.some((price) => price !== null && typeof price !== 'number'))
    throw new TypeError('OHLC 价格需要数值或 null')
  if (
    typeof open !== 'number' ||
    typeof high !== 'number' ||
    typeof low !== 'number' ||
    typeof close !== 'number' ||
    ![open, high, low, close].every(Number.isFinite)
  )
    return undefined
  const color = declaration.color === undefined ? DEFAULT_PLOT_COLOR : declaration.color
  return {
    open,
    high: Math.max(open, high, low, close),
    low: Math.min(open, high, low, close),
    close,
    color,
    wickColor:
      declaration.kind === 'candle' && declaration.wickColor !== undefined
        ? declaration.wickColor
        : color,
    borderColor:
      declaration.kind === 'candle' && declaration.borderColor !== undefined
        ? declaration.borderColor
        : color,
  }
}
