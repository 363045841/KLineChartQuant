/**
 * 更细周期档位：数据源声明的可请求周期与图表周期求交，绘图不维护第二份列表。
 *
 * 能力事实来自 `MarketDataService.supportedBarPeriods`；这里只做“取更细 + 解析自动”的推导。
 */

import { periodMs } from '@/foundation/time/period.js'

/** 一个可选的更细周期；标签由周期毫秒宽度派生。 */
export interface FinerTimeframe {
  readonly value: string
  readonly barMs: number
  readonly label: string
}

/** 自动档位；具体周期由数据源能力解析。 */
export const DRAWING_TIMEFRAME_AUTO = { value: 'auto', label: '自动' } as const

/**
 * 周期标签：分钟 / 小时 / 天由毫秒宽度派生，不维护第二张表。
 *
 * @param timeframe 周期字符串或 `auto`
 * @returns 面向用户的短标签；未知周期原样返回
 */
export function formatTimeframeLabel(timeframe: string): string {
  if (timeframe === DRAWING_TIMEFRAME_AUTO.value) return DRAWING_TIMEFRAME_AUTO.label
  const milliseconds = periodMs(timeframe)
  if (!(milliseconds > 0)) return timeframe
  if (milliseconds % 86_400_000 === 0) return `${milliseconds / 86_400_000}D`
  if (milliseconds % 3_600_000 === 0) return `${milliseconds / 3_600_000}h`
  return `${milliseconds / 60_000}m`
}

/**
 * 数据源声明支持的周期里，比图表周期更细的档位。
 *
 * @param supported 数据源声明支持的周期；由行情服务按当前品种解析
 * @param chartPeriod 图表周期
 * @returns 按毫秒宽度升序的可用档位；没有可用档位时为空
 */
export function finerTimeframes(
  supported: readonly string[],
  chartPeriod: string | undefined,
): readonly FinerTimeframe[] {
  const chartMs = periodMs(chartPeriod)
  if (!(chartMs > 0)) return []
  return supported
    .map((value) => ({ value, barMs: periodMs(value) }))
    .filter((item) => item.barMs > 0 && item.barMs < chartMs)
    .sort((left, right) => left.barMs - right.barMs)
    .map((item) => ({ ...item, label: formatTimeframeLabel(item.value) }))
}

/**
 * 解析形状声明的周期：可用档位里显式选择优先，否则取不超过图表周期四分之一的最粗档位。
 *
 * @param requested 形状声明的周期或 `auto`；不在可用档位时同样走自动
 * @param candidates 数据源与图表周期共同决定的可选档位
 * @param chartPeriod 图表周期
 * @returns 实际读取的周期；没有可用档位时为 null
 */
export function resolveFinerTimeframe(
  requested: string,
  candidates: readonly FinerTimeframe[],
  chartPeriod: string | undefined,
): string | null {
  if (candidates.length === 0) return null
  const explicit = requested.trim()
  if (explicit !== DRAWING_TIMEFRAME_AUTO.value) {
    const match = candidates.find((item) => item.value === explicit)
    if (match !== undefined) return match.value
  }
  const target = periodMs(chartPeriod) / 4
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const candidate = candidates[index]!
    if (candidate.barMs <= target) return candidate.value
  }
  return candidates[0]!.value
}
