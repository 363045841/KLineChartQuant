/**
 * 自动明细周期：由调用方注入当前品种声明的可用周期，再按主图周期与根数预算选档。
 *
 * 规则分两层：
 * 1. 下限表决定「细到什么程度」——主图越长，明细越粗，避免日线图用 1 分钟明细。
 * 2. 预算是安全绳——窗口换算出的根数超过预算时，逐档加粗，直到不超或已经等于主图周期。
 */
import {
  compareKLinePeriod,
  klinePeriodSeconds,
  type KLinePeriod,
} from '@363045841yyt/klinechart-plot-contracts'

/** 自动明细的解析结果。 */
export interface AutoDetail {
  /** 选中的明细周期。 */
  readonly period: KLinePeriod
  /** 按预算换算出的明细根数。 */
  readonly bars: number
}

/** 周期名义分钟数；非法周期由解析器显式拒绝。 */
function minutesOf(period: KLinePeriod): number {
  return klinePeriodSeconds(period) / 60
}

/**
 * 主图周期对应的明细下限（分钟）。
 *
 * 分档依据是「这个周期上的一块分布，用多细的明细已经看不出差别」：
 * 15 分钟以内用 1 分钟，1 小时用 5 分钟，4 小时用 15 分钟，日线用 1 小时，
 * 周线用 4 小时，更长周期（月/季/年）直接用日线。
 */
function floorMinutes(mainMinutes: number): number {
  if (mainMinutes <= 15) return 1
  if (mainMinutes <= 60) return 5
  if (mainMinutes <= 240) return 15
  if (mainMinutes <= 1440) return 60
  if (mainMinutes <= 10_080) return 240
  return 1440
}

/**
 * 解析自动明细周期。
 *
 * @param mainPeriod 主图周期
 * @param availablePeriods 当前品种能力声明的可用周期；由调用方从能力查询注入
 * @param lookbackMinutes 需要覆盖的窗口（分钟）
 * @param maxBars 明细根数预算
 * @returns 明细周期与应取的明细根数
 */
export function resolveAutoDetail(
  mainPeriod: KLinePeriod,
  availablePeriods: readonly KLinePeriod[],
  lookbackMinutes: number,
  maxBars: number,
): AutoDetail {
  const mainMinutes = minutesOf(mainPeriod)
  const window = Math.max(1, Math.ceil(lookbackMinutes))
  const budget = Math.max(1, Math.floor(maxBars))
  const floor = Math.min(floorMinutes(mainMinutes), mainMinutes)
  const candidates = [...new Set(availablePeriods)]
    .map((period) => ({ period, minutes: minutesOf(period) }))
    .filter((item) => item.minutes >= floor && item.minutes <= mainMinutes)
    .sort((left, right) => compareKLinePeriod(left.period, right.period))
  if (candidates.length === 0) {
    throw new TypeError(`自动明细没有可用档位：主图 ${mainPeriod}`)
  }
  // 与 TV 的取数原则一致：先保精度，窗口放不下就逐档加粗明细，而不是砍掉要显示的期数。
  let chosen = candidates[0]!
  for (const candidate of candidates) {
    chosen = candidate
    if (Math.ceil(window / candidate.minutes) <= budget) break
  }
  const required = Math.ceil(window / chosen.minutes)
  if (required > budget) {
    // 最粗档位仍超预算：覆盖不足是事实，必须显式说明，不能静默截断。
    console.info(`自动明细覆盖不足：窗口需要 ${required} 根，预算 ${budget} 根`)
  }
  return { period: chosen.period, bars: Math.min(budget, Math.max(1, required)) }
}
