// 模型能力页交互：维护图片输入声明并在保存时写入宿主模型记录。
import {
  type ModelInputModality,
  type ProviderModelView,
  type ProviderView,
  resolveModelInputModalities,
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
  const declaredByCatalog = computed(() => model().catalogInputModalities !== undefined)
  const effective = computed(() => resolveModelInputModalities(model()))
  const supportsImage = ref(effective.value.includes('image'))
  const saving = ref(false)
  const dirty = computed(
    () => !declaredByCatalog.value && supportsImage.value !== effective.value.includes('image'),
  )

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

  return { supportsImage, declaredByCatalog, dirty, saving, save }
}
