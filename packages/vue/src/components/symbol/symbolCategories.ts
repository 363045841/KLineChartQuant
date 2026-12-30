/** 品种品类 chips 的展示分组：只消费现有 InstrumentType 契约，不新增品类枚举。 */
import type { InstrumentType } from '@363045841yyt/klinechart-core/market-data'

interface SymbolCategoryOption {
  readonly id: string
  readonly label: string
  readonly types: readonly InstrumentType[] | undefined
}

/** 品类筛选项的唯一声明；`types` 为 undefined 表示全部品类。 */
export const SYMBOL_CATEGORY_OPTIONS = [
  { id: 'all', label: '全部', types: undefined },
  { id: 'stock', label: '股票', types: ['stock'] },
  { id: 'fund', label: '基金', types: ['fund', 'etf'] },
  { id: 'future', label: '期货', types: ['future'] },
  { id: 'forex', label: '外汇', types: ['forex'] },
  { id: 'crypto', label: '加密货币', types: ['crypto'] },
  { id: 'index', label: '指数', types: ['index'] },
  { id: 'option', label: '期权', types: ['option'] },
] as const satisfies readonly SymbolCategoryOption[]

/** 品类筛选 ID 由选项表派生，避免与展示项目二次定义。 */
export type SymbolCategoryId = (typeof SYMBOL_CATEGORY_OPTIONS)[number]['id']

/** 返回某个品类选项对应的可筛选类型；全部品类返回 undefined。 */
export function symbolCategoryTypes(
  id: SymbolCategoryId,
): readonly InstrumentType[] | undefined {
  return SYMBOL_CATEGORY_OPTIONS.find((entry) => entry.id === id)?.types
}
