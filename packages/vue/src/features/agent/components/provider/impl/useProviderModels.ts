// Provider 模型列表投影：唯一模型源是本机快照，目录只用于标记远端当前提供状态。
import type { ProviderModelView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
import type { ProviderCatalogState } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref } from 'vue'

interface ProviderModelListRow {
  model: ProviderModelView
  offline: boolean
  enabled: boolean
}

/** 把本机模型集合投影为带启用/离线状态的筛选后行。 */
export function useProviderModels(
  provider: () => ProviderView,
  catalogState: () => ProviderCatalogState | null,
) {
  const search = ref('')
  const rows = computed<ProviderModelListRow[]>(() => {
    const current = provider()
    const state = catalogState()
    const availableIds =
      state?.phase === 'ready' ? new Set(state.availableModelIds) : null
    const disabledIds = new Set(current.disabledModelIds)
    const entries = current.models.map((model) => ({
      model,
      offline: availableIds !== null && !availableIds.has(model.id),
      enabled: !disabledIds.has(model.id),
    }))
    const query = search.value.trim().toLowerCase()
    if (!query) return entries
    return entries.filter(({ model }) =>
      [model.name, model.id].some((value) => value.toLowerCase().includes(query)),
    )
  })
  return { search, rows }
}
