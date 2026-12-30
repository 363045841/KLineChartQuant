// 模型能力页交互：维护图片输入声明并在保存时写入宿主模型记录。
import type {
  ModelInputModality,
  ProviderModelView,
  ProviderView,
} from '@vue-src/features/agent/agent-contracts.js'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref } from 'vue'

/** 管理模型能力表单草稿与保存命令。 */
export function useProviderModelCapabilities(
  store: AgentProviderSettingsStore,
  provider: () => ProviderView,
  model: () => ProviderModelView,
  onSaved: () => void,
) {
  const supportsImage = ref(model().inputModalities.includes('image'))
  const saving = ref(false)
  const dirty = computed(() => supportsImage.value !== model().inputModalities.includes('image'))

  /** 保存模型输入模态；成功后返回上一级页面。 */
  async function save(): Promise<void> {
    if (!dirty.value || saving.value) return
    store.clearError('models')
    saving.value = true
    const inputModalities: ModelInputModality[] = supportsImage.value ? ['text', 'image'] : ['text']
    try {
      const saved = await store.setModelInputModalities(provider().id, model().id, inputModalities)
      if (saved) onSaved()
    } finally {
      saving.value = false
    }
  }

  return { supportsImage, dirty, saving, save }
}
