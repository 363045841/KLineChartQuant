/** 指标选择器共享契约：Navigator 页面 ID、分组常量与类型守卫。 */

export const INDICATOR_SELECTOR_SECTIONS = {
  favorites: 'favorites',
  indicators: 'indicators',
  scripts: 'scripts',
} as const

export type IndicatorSelectorPage =
  (typeof INDICATOR_SELECTOR_SECTIONS)[keyof typeof INDICATOR_SELECTOR_SECTIONS]

/** 判断持久化或外部输入是否为合法指标选择器页面。 */
export function isIndicatorSelectorPage(value: string): value is IndicatorSelectorPage {
  return (
    value === INDICATOR_SELECTOR_SECTIONS.favorites ||
    value === INDICATOR_SELECTOR_SECTIONS.indicators ||
    value === INDICATOR_SELECTOR_SECTIONS.scripts
  )
}
