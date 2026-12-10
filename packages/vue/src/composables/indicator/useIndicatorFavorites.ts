/** 指标收藏视图：订阅 Core 唯一状态，仅持有当前导航项，不复制收藏数据。 */

import type {
  ChartController,
  IndicatorDefinition,
} from '@363045841yyt/klinechart-core/controllers'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import { computed, type Ref, ref } from 'vue'

export const INDICATOR_SELECTOR_SECTIONS = {
  favorites: 'favorites',
  indicators: 'indicators',
  scripts: 'scripts',
} as const

/** 根据导航与搜索后的目录派生列表，收藏写入由控制器统一处理。 */
export function useIndicatorFavorites(
  controller: Ref<ChartController | null>,
  availableIndicators: Ref<ReadonlyArray<IndicatorDefinition>>,
) {
  const section = ref<
    (typeof INDICATOR_SELECTOR_SECTIONS)[keyof typeof INDICATOR_SELECTOR_SECTIONS]
  >(INDICATOR_SELECTOR_SECTIONS.indicators)
  const favoriteIds = useControllerSignal(
    controller,
    (api) => api.favoriteIndicatorIds,
    () => [],
  )
  const favoriteSet = computed(() => new Set(favoriteIds.value))
  const filteredIndicators = computed(() => {
    if (section.value === INDICATOR_SELECTOR_SECTIONS.favorites) {
      return availableIndicators.value.filter((indicator) => favoriteSet.value.has(indicator.id))
    }
    // 两个分区互斥：用户脚本与显式声明 scripts 的内置脚本进「用户自定义脚本」，其余进「指标」。
    const wantsScripts = section.value === INDICATOR_SELECTOR_SECTIONS.scripts
    return availableIndicators.value.filter(
      (indicator) =>
        wantsScripts ===
        (indicator.documentIdentity === 'user' || indicator.panelSection === 'scripts'),
    )
  })

  /** 使用当前 Core 快照决定下一状态，不做本地乐观写入。 */
  function toggleFavorite(indicatorId: string): void {
    controller.value?.setIndicatorFavorite(indicatorId, !favoriteSet.value.has(indicatorId))
  }

  return { section, favoriteSet, filteredIndicators, toggleFavorite }
}
