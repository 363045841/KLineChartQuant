/**
 * K 线周期档位的单一事实来源：类型、展示顺序与标签、类型守卫。
 * 下拉组件负责渲染，工具栏负责按品种能力过滤，二者共用本模块避免档位列表漂移。
 *
 * 周期标签走前端展示映射（1 分钟 / 1 日 …），类型仍是 `KLinePeriod` 原始值；
 * 分时与五日分时是数据视图，不属于 `KLinePeriod`，保留独立标签。
 */
import { KLINE_PERIODS, KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import { formatKLinePeriod } from '@vue-src/composables/market/periodLabels.js'

export type KLineLevel = KLinePeriod | 'timeshare' | '5daytimeshare'

/** 下拉选项的展示顺序与标签，supportedLevels 只做过滤、不重排。 */
export const K_LINE_LEVEL_OPTIONS: ReadonlyArray<{ label: string; value: KLineLevel }> = [
  { label: '分时', value: 'timeshare' },
  { label: '5日分时', value: '5daytimeshare' },
  ...KLINE_PERIODS.map((period) => ({ label: formatKLinePeriod(period), value: period })),
]

/** 判断数据源周期是否属于图表可展示的 K 线档位。 */
export function isKLineLevel(level: string): level is KLineLevel {
  return K_LINE_LEVEL_OPTIONS.some((option) => option.value === level)
}
