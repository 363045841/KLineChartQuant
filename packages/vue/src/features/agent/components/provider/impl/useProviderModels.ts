// Provider 模型列表投影：合并远端目录与本机模型集合，按停用黑名单求差集并维护本地搜索。
import type {
  ProviderCatalogView,
  ProviderModelView,
  ProviderView,
} from '@vue-src/features/agent/agent-contracts.js'
import { computed, ref } from 'vue'

interface ProviderModelListRow {
  model: ProviderModelView
  offline: boolean
  enabled: boolean
}

/** 把远端目录模型和本机历史模型投影为带启用/离线状态的筛选后行。 */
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
    const disabledIds = new Set(current.disabledModelIds)
    const entries: ProviderModelListRow[] = [
      ...availableModels.map((model) => ({
        model,
        offline: false,
        enabled: !disabledIds.has(model.id),
      })),
      ...current.models
        .filter((model) => !availableIds.has(model.id))
        .map((model) => ({
          model,
          offline: remote !== null,
          enabled: !disabledIds.has(model.id),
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
