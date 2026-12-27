/**
 * K 线周期档位的前端展示模型。
 *
 * 可选项来自当前品种能力声明与收藏，周期标签和顺序由 plot-contracts 解析派生；
 * 分时与五日分时是数据视图，不是 K 线周期，仍单独列在最前。
 */
import {
  compareKLinePeriod,
  formatKLinePeriod,
  isKLinePeriod,
  KLinePeriod,
} from '@363045841yyt/klinechart-plot-contracts'

export type KLineLevel = KLinePeriod | 'timeshare' | '5daytimeshare'

/** 数据视图档位固定顺序；不属于周期体系。 */
const VIEW_LEVELS: ReadonlyArray<{ readonly label: string; readonly value: KLineLevel }> = [
  { label: '分时', value: 'timeshare' },
  { label: '5日分时', value: '5daytimeshare' },
]

/** 判断字符串是否为可展示的档位：数据视图或规范 K 线周期。 */
export function isKLineLevel(level: string): level is KLineLevel {
  return level === 'timeshare' || level === '5daytimeshare' || isKLinePeriod(level)
}

/**
 * 把周期值转为用户可见标签；未知值原样返回，不静默替换默认周期。
 *
 * @param level 周期或数据视图值
 * @returns 展示标签
 */
export function formatKLineLevelLabel(level: string): string {
  const view = VIEW_LEVELS.find((item) => item.value === level)
  if (view) return view.label
  return isKLinePeriod(level) ? formatKLinePeriod(level) : level
}

/**
 * 生成菜单选项全集：固定展示视图、标准别名、当前能力声明与历史收藏的并集。
 *
 * 菜单可见项仍由 supportedLevels 过滤；并入标准别名与收藏只为让不支持项的收藏 chip 保留可恢复入口。
 *
 * @param supported 当前品种能力声明的档位
 * @param favorites 用户收藏档位
 * @returns 按展示顺序排列的选项
 */
export function buildKLineLevelOptions(
  supported: readonly KLineLevel[],
  favorites: readonly KLineLevel[],
): ReadonlyArray<{ readonly label: string; readonly value: KLineLevel }> {
  const levels = new Set<KLineLevel>([
    ...VIEW_LEVELS.map((item) => item.value),
    ...Object.values(KLinePeriod),
    ...supported,
    ...favorites,
  ])
  const viewValues = new Set<KLineLevel>(VIEW_LEVELS.map((item) => item.value))
  const periods = [...levels].filter((level) => !viewValues.has(level)).sort(compareKLinePeriod)
  return [
    ...VIEW_LEVELS.filter((item) => levels.has(item.value)),
    ...periods.map((period) => ({ label: formatKLinePeriod(period), value: period })),
  ]
}
