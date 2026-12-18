/** 指标周期可见性判定：只使用统一周期比较器，不维护排名表。 */
import {
  compareKLinePeriod,
  type KLinePeriod,
  type TimeframeVisibility,
} from '@363045841yyt/klinechart-plot-contracts'

/**
 * 判断当前周期是否落在可见性规则的参考周期一侧。
 *
 * @param visibility 可见性规则；未声明或 all 表示不限
 * @param period 当前周期
 * @returns 是否可见
 */
export function isVisibleInPeriod(
  visibility: TimeframeVisibility | undefined,
  period: KLinePeriod,
): boolean {
  if (visibility === undefined || visibility.mode === 'all') return true
  const comparison = compareKLinePeriod(period, visibility.period)
  switch (visibility.mode) {
    case 'above':
      return comparison >= 0
    case 'below':
      return comparison <= 0
    case 'current':
      return comparison === 0
  }
}
