/**
 * 自动明细周期：按主图周期与根数预算挑一个既够细、又不会把根数打爆的低周期。
 *
 * 规则分两层：
 * 1. 下限表决定「细到什么程度」——主图越长，明细越粗，避免日线图用 1 分钟明细。
 * 2. 预算是安全绳——窗口换算出的根数超过预算时，逐档加粗，直到不超或已经等于主图周期。
 *
 * 周期宽度只由 plot-contracts 的 `timeframeSeconds` 解释，这里复用宿主已有的
 * `periodMs`，不再维护第二张周期分钟表。
 */
import { KLINE_PERIODS, type KLinePeriod } from '@/data/provider/types.js'
import { periodMs } from '@/foundation/time/period.js'

/** 自动明细的解析结果。 */
export interface AutoDetail {
  /** 选中的明细周期。 */
  readonly period: KLinePeriod
  /** 按预算换算出的明细根数。 */
  readonly bars: number
}

/** 周期对应的分钟数；未知周期返回 undefined，不做默认猜测。 */
function minutesOf(period: KLinePeriod): number | undefined {
  const milliseconds = periodMs(period)
  return milliseconds > 0 ? milliseconds / 60_000 : undefined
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
  const mainMinutes = minutesOf(mainPeriod)
  if (mainMinutes === undefined) {
    throw new TypeError(`自动明细不支持主图周期 ${mainPeriod}`)
  }
  const window = Math.max(1, Math.ceil(lookbackMinutes))
  const budget = Math.max(1, Math.floor(maxBars))
  const floor = Math.min(floorMinutes(mainMinutes), mainMinutes)
  // 候选是「不细于下限、不粗于主图」的真实周期；顺序由 KLINE_PERIODS 决定（由细到粗）。
  const candidates = KLINE_PERIODS.flatMap((period) => {
    const minutes = minutesOf(period)
    return minutes === undefined || minutes < floor || minutes > mainMinutes
      ? []
      : [{ period, minutes }]
  })
  if (candidates.length === 0) {
    throw new TypeError(`自动明细没有可用档位：主图 ${mainPeriod}`)
  }
  // 与 TV 的取数原则一致：先保精度，窗口放不下就逐档加粗明细，而不是砍掉要显示的期数。
  // 周期越长、保留期数越多，明细越粗，取数量反而更少。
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
