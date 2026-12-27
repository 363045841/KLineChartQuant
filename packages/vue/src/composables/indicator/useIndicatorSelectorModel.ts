/** 指标选择器目录投影：把指标定义投影成公共 Navigator 分组，不维护第二套导航模型。 */
import type {
  ChartController,
  IndicatorDefinition,
} from '@363045841yyt/klinechart-core/controllers'
import type {
  NavigatorGroup,
  NavigatorItemDescriptor,
  NavigatorPageDescriptor,
} from '@vue-src/components/common/navigation/types.js'
import {
  INDICATOR_SELECTOR_SECTIONS,
  type IndicatorSelectorPage,
} from '@vue-src/components/indicator/types.js'
import { IconCode, IconMathFunction, IconStar } from '@vue-src/icons/index.js'
import { computed, type Ref } from 'vue'
import { useIndicatorFavorites } from './useIndicatorFavorites.js'

/** 把指标标签、长名称与说明合并成 Navigator 搜索关键词。 */
function indicatorKeywords(indicator: IndicatorDefinition): readonly string[] {
  return [indicator.name, indicator.description, indicator.label]
    .filter((value): value is string => typeof value === 'string' && value.length > 0)
    .filter((value, index, list) => list.indexOf(value) === index)
}

/** 指标条目统一复用公共 NavigatorItemDescriptor，列表通过 id 回查定义。 */
function toItem(indicator: IndicatorDefinition): NavigatorItemDescriptor {
  return { id: indicator.id, label: indicator.label, keywords: indicatorKeywords(indicator) }
}

/**
 * 构建三个指标页面：收藏、全部指标、用户自定义脚本。
 *
 * @param controller 当前图表控制器负责收藏单一事实来源
 * @param available 已按替换位置与脚本开关过滤后的指标集合
 * @param scriptsEnabled 是否显示用户自定义脚本分组
 */
export function useIndicatorSelectorModel(
  controller: Readonly<Ref<ChartController | null>>,
  available: Readonly<Ref<readonly IndicatorDefinition[]>>,
  scriptsEnabled: Readonly<Ref<boolean>> = computed(() => true),
) {
  const { favoriteSet, toggleFavorite } = useIndicatorFavorites(controller)
  const groups = computed<readonly NavigatorGroup<IndicatorSelectorPage>[]>(() => {
    const favoriteItems = available.value
      .filter((indicator) => favoriteSet.value.has(indicator.id))
      .map(toItem)
    const builtinItems = available.value
      .filter(
        (indicator) => indicator.source !== 'script' || indicator.documentIdentity === 'builtin',
      )
      .map(toItem)
    const pages: NavigatorPageDescriptor<IndicatorSelectorPage>[] = [
      {
        id: INDICATOR_SELECTOR_SECTIONS.favorites,
        label: '收藏指标',
        icon: IconStar,
        keywords: ['favorites', '收藏'],
        items: favoriteItems,
      },
      {
        id: INDICATOR_SELECTOR_SECTIONS.indicators,
        label: '指标',
        icon: IconMathFunction,
        keywords: ['indicators', 'builtin'],
        items: builtinItems,
      },
    ]
    if (scriptsEnabled.value) {
      pages.push({
        id: INDICATOR_SELECTOR_SECTIONS.scripts,
        label: '用户自定义脚本',
        icon: IconCode,
        keywords: ['scripts', '用户自定义脚本', '脚本'],
        items: available.value
          .filter((indicator) => indicator.documentIdentity === 'user')
          .map(toItem),
      })
    }
    return [{ id: 'indicator-sections', label: '指标分类', pages }]
  })

  return { groups, favoriteSet, toggleFavorite }
}
