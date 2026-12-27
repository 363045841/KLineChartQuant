/** 指标收藏状态：收藏集合只读投射 Core 信号，写入通过 ChartController 提交。 */
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import { computed, type Ref } from 'vue'

/** 绑定图表收藏集合并提供唯一的收藏切换入口。 */
export function useIndicatorFavorites(controller: Readonly<Ref<ChartController | null>>) {
  const favoriteIds = useControllerSignal(
    controller,
    (api) => api.favoriteIndicatorIds,
    () => [],
  )
  const favoriteSet = computed(() => new Set(favoriteIds.value))

  /** 切换收藏状态；写入目标状态由 Core 信号唯一维护。 */
  function toggleFavorite(indicatorId: string): void {
    controller.value?.setIndicatorFavorite(indicatorId, !favoriteSet.value.has(indicatorId))
  }

  return { favoriteSet, toggleFavorite }
}
