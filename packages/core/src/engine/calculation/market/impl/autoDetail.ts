/**
 * 自动明细周期：按主图周期与根数预算挑一个既够细、又不会把根数打爆的低周期。
 *
 * 规则分两层：
 * 1. 下限表决定「细到什么程度」——主图越长，明细越粗，避免日线图用 1 分钟明细。
 * 2. 预算是安全绳——窗口换算出的根数超过预算时，逐档加粗，直到不超或已经等于主图周期。
 *
 * 明细周期永远不高于主图周期，否则请求侧会直接报错。
 */
import { KLINE_PERIODS, KLinePeriod } from '@/data/provider/types.js'

/** 各周期对应的分钟数；只覆盖可作为明细的周期。 */
const PERIOD_MINUTES: Readonly<Record<string, number>> = {
  [KLinePeriod.Min1]: 1,
  [KLinePeriod.Min5]: 5,
  [KLinePeriod.Min15]: 15,
  [KLinePeriod.Min30]: 30,
  [KLinePeriod.Min60]: 60,
  [KLinePeriod.Hour4]: 240,
  [KLinePeriod.Daily]: 1440,
  [KLinePeriod.Weekly]: 10080,
  [KLinePeriod.Monthly]: 43200,
}

/** 由细到粗的候选明细周期。 */
const CANDIDATES: readonly KLinePeriod[] = [
  KLinePeriod.Min1,
  KLinePeriod.Min5,
  KLinePeriod.Min15,
  KLinePeriod.Min30,
  KLinePeriod.Min60,
  KLinePeriod.Hour4,
  KLinePeriod.Daily,
  KLinePeriod.Weekly,
  KLinePeriod.Monthly,
]

/** 自动明细的解析结果。 */
export interface AutoDetail {
  /** 选中的明细周期。 */
  readonly period: KLinePeriod
  /** 按预算换算出的明细根数。 */
  readonly bars: number
}

/**
 * 主图周期对应的明细下限（分钟）。
 *
 * 分档依据是「这个周期上的一块分布，用多细的明细已经看不出差别」：
 * 15 分钟以内用 1 分钟，1 小时用 5 分钟，4 小时用 15 分钟，日线用 1 小时，
 * 周线用 4 小时，更长周期直接用日线。
 */
function floorMinutes(mainMinutes: number): number {
  if (mainMinutes <= 15) return 1
  if (mainMinutes <= 60) return 5
  if (mainMinutes <= 240) return 15
  if (mainMinutes <= 1440) return 60
  if (mainMinutes <= 10080) return 240
  return 1440
}

/**
 * 解析自动明细周期。
 *
 * @param mainPeriod - 主图周期
 * @param lookbackMinutes - 需要覆盖的窗口（分钟）
 * @param maxBars - 明细根数预算
 * @returns 明细周期与应取的明细根数
 */
export function resolveAutoDetail(
  mainPeriod: KLinePeriod,
  lookbackMinutes: number,
  maxBars: number,
): AutoDetail {
  const mainMinutes = PERIOD_MINUTES[mainPeriod]
  if (mainMinutes === undefined) {
    throw new TypeError(`自动明细不支持主图周期 ${mainPeriod}`)
  }
  const window = Math.max(1, Math.ceil(lookbackMinutes))
  const budget = Math.max(1, Math.floor(maxBars))
  const floor = Math.min(floorMinutes(mainMinutes), mainMinutes)
  let chosen = floor
  // 与 TV 的取数原则一致：先保精度，窗口放不下就逐档加粗明细，而不是砍掉要显示的期数。
  // 周期越长、保留期数越多，明细越粗，取数量反而更少。
  for (const candidate of CANDIDATES) {
    const minutes = PERIOD_MINUTES[candidate]!
    if (minutes < floor || minutes > mainMinutes) continue
    chosen = minutes
    if (Math.ceil(window / minutes) <= budget) break
  }
  return {
    period: CANDIDATES.find((candidate) => PERIOD_MINUTES[candidate] === chosen)!,
    bars: Math.min(budget, Math.max(1, Math.ceil(window / chosen))),
  }
}

/** 周期是否在自动明细的候选表内（用于参数校验）。 */
export function isAutoDetailPeriod(period: string): boolean {
  return KLINE_PERIODS.includes(period as KLinePeriod) && PERIOD_MINUTES[period] !== undefined
}
