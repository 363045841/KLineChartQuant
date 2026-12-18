// 指标周期可见性：周期单位与数值由 plot-contracts 的唯一解析结果派生，不维护静态映射表。
import {
  parseKLinePeriod,
  type KLinePeriod,
  type TimeframeVisibility,
} from '@363045841yyt/klinechart-plot-contracts'
import { isVisibleInPeriod } from '../../data/provider/timeframeVisibility.js'
import type { IndicatorPeriodUnit, IndicatorPeriodVisibility } from './indicatorMetadata.js'

/** 周期解析后的指标可见性单位与数值。 */
export interface ParsedIndicatorPeriod {
  readonly unit: IndicatorPeriodUnit
  readonly value: number
}

/**
 * 把规范周期映射成指标可见性使用的单位与数值。
 *
 * @param period 规范周期
 * @returns 单位与数值
 */
export function parseIndicatorPeriod(period: KLinePeriod): ParsedIndicatorPeriod {
  const parsed = parseKLinePeriod(period)
  if (parsed.kind === 'calendar') {
    return parsed.count % 3 === 0
      ? { unit: 'quarter', value: parsed.count / 3 }
      : { unit: 'month', value: parsed.count }
  }
  switch (parsed.unit) {
    case 'S':
      return { unit: 'second', value: parsed.seconds }
    case 'minute':
      return parsed.seconds >= 3600 && parsed.seconds % 3600 === 0
        ? { unit: 'hour', value: parsed.seconds / 3600 }
        : { unit: 'minute', value: parsed.seconds / 60 }
    case 'D':
      return { unit: 'day', value: parsed.count }
    case 'W':
      return { unit: 'week', value: parsed.count }
  }
}

/**
 * 判断指标在当前周期是否可见。
 *
 * @param period 当前图表周期
 * @param ranges 指标声明的可见范围
 * @param timeframeVisibility 实例级周期可见性规则
 * @returns 是否可见
 */
export function isIndicatorVisibleOnPeriod(
  period: KLinePeriod,
  ranges: readonly IndicatorPeriodVisibility[] | undefined,
  timeframeVisibility?: TimeframeVisibility,
): boolean {
  if (!isVisibleInPeriod(timeframeVisibility, period)) return false
  if (ranges === undefined || ranges.length === 0) return true
  const parsed = parseIndicatorPeriod(period)
  return ranges.some((range) => {
    if (range.unit !== parsed.unit) return false
    if (range.min !== undefined && parsed.value < range.min) return false
    if (range.max !== undefined && parsed.value > range.max) return false
    return true
  })
}
