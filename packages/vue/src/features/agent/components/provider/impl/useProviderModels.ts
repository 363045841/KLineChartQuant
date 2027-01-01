// Provider 模型列表投影：唯一模型源是本机快照，行只携带启停状态。
import { isModelEnabled } from '@vue-src/features/agent/agent-contracts.js'
import type { ProviderModelView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
import { computed, ref } from 'vue'

interface ProviderModelListRow {
  model: ProviderModelView
  enabled: boolean
}

/** 把本机模型集合投影为带启用状态的筛选后行。 */
export function useProviderModels(provider: () => ProviderView) {
  const search = ref('')
  const rows = computed<ProviderModelListRow[]>(() => {
    const current = provider()
    const entries = current.models.map((model) => ({
      model,
      enabled: isModelEnabled(current, model.id),
    }))
    const query = search.value.trim().toLowerCase()
    if (!query) return entries
    return entries.filter(({ model }) =>
      [model.name, model.id].some((value) => value.toLowerCase().includes(query)),
    )
  })
  return { search, rows }
}
