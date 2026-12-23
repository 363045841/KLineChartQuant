// Provider 模型列表投影：合并远端可用目录与启用模型集合，并维护本地搜索。
import type {
  ProviderCatalogView,
  ProviderModelView,
  ProviderView,
} from '@vue-src/features/agent/agent-contracts.js'
import { computed, ref } from 'vue'

export interface ProviderModelListRow {
  model: ProviderModelView
  offline: boolean
  enabled: boolean
}

/** 把远端可用模型和启用模型投影为带启用/离线状态的筛选后行。 */
export function useProviderModels(
  provider: () => ProviderView,
  catalog: () => ProviderCatalogView | null,
) {
  const search = ref('')
  const rows = computed<ProviderModelListRow[]>(() => {
    const current = provider()
    const remote = catalog()
    const availableModels = remote?.availableModels ?? []
    const availableIds = new Set(availableModels.map((model) => model.id))
    const enabledIds = new Set(current.enabledModels.map((model) => model.id))
    const entries: ProviderModelListRow[] = [
      ...availableModels.map((model) => ({
        model,
        offline: false,
        enabled: enabledIds.has(model.id),
      })),
      ...current.enabledModels
        .filter((model) => !availableIds.has(model.id))
        .map((model) => ({
          model,
          offline: remote !== null,
          enabled: true,
        })),
    ]
    const query = search.value.trim().toLowerCase()
    if (!query) return entries
    return entries.filter(({ model }) =>
      [model.name, model.id].some((value) => value.toLowerCase().includes(query)),
    )
  })
  return { search, rows }
}
