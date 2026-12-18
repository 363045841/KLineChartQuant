/**
 * 明细周期候选筛选：能力事实来自 `MarketDataService.supportedBarPeriods`，
 * 这里只做「取更细 + 解析自动」的派生，不维护周期表。
 */
import {
  AUTO_PERIOD,
  compareKLinePeriod,
  formatKLinePeriod,
  klinePeriodSeconds,
  parseKLinePeriod,
  type KLinePeriod,
} from '@363045841yyt/klinechart-plot-contracts'

/** 一个候选的更细周期；标签只由规范周期派生。 */
export interface FinerTimeframe {
  readonly value: KLinePeriod
  readonly barMs: number
  readonly label: string
}

/** 自动档位：不是真实周期，只作为绘图形状参数取值。 */
export const DRAWING_TIMEFRAME_AUTO = { value: AUTO_PERIOD, label: '自动' } as const

/**
 * 周期紧凑标签：由解析结果派生，不查表。
 *
 * @param timeframe 规范周期
 * @returns 紧凑标签
 */
export function formatTimeframeLabel(timeframe: KLinePeriod): string {
  if (timeframe === DRAWING_TIMEFRAME_AUTO.value) return DRAWING_TIMEFRAME_AUTO.label
  const parsed = parseKLinePeriod(timeframe)
  if (parsed.kind === 'calendar') return formatKLinePeriod(timeframe)
  const seconds = parsed.seconds
  if (seconds % 86_400 === 0) return `${seconds / 86_400}D`
  if (seconds % 3_600 === 0) return `${seconds / 3_600}h`
  if (seconds % 60 === 0) return `${seconds / 60}m`
  return `${seconds}s`
}

/**
 * 从声明的支持周期中筛出比图表周期更细的候选，按粗细排序。
 *
 * @param supported 能力查询返回的支持周期
 * @param chartPeriod 当前图表周期
 * @returns 更细周期候选
 */
export function finerTimeframes(
  supported: readonly KLinePeriod[],
  chartPeriod: KLinePeriod,
): readonly FinerTimeframe[] {
  const chartSeconds = klinePeriodSeconds(chartPeriod)
  return [...new Set(supported)]
    .filter((value) => klinePeriodSeconds(value) < chartSeconds)
    .sort(compareKLinePeriod)
    .map((value) => ({
      value,
      barMs: klinePeriodSeconds(value) * 1000,
      label: formatTimeframeLabel(value),
    }))
}

/**
 * 解析绘制使用的目标周期；请求值非自动时必须命中候选集合。
 *
 * @param requested 请求的周期或自动值
 * @param candidates 能力派生的候选
 * @param chartPeriod 当前图表周期
 * @returns 选中的周期，无候选时为 null
 */
export function resolveFinerTimeframe(
  requested: string,
  candidates: readonly FinerTimeframe[],
  chartPeriod: KLinePeriod,
): KLinePeriod | null {
  if (candidates.length === 0) return null
  const explicit = requested.trim()
  if (explicit !== DRAWING_TIMEFRAME_AUTO.value) {
    const match = candidates.find((item) => item.value === explicit)
    if (match !== undefined) return match.value
  }
  const target = klinePeriodSeconds(chartPeriod) / 4
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const candidate = candidates[index]!
    if (candidate.barMs <= target * 1000) return candidate.value
  }
  return candidates[0]!.value
}
