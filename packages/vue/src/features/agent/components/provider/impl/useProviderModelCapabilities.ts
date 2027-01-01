// 模型能力页交互：图片输入声明直接写入宿主模型记录，页面只消费快照派生。
import {
  type ModelInputModality,
  type ProviderModelView,
  type ProviderView,
  resolveModelInputModalities,
} from '@vue-src/features/agent/agent-contracts.js'
import type { AgentProviderSettingsStore } from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref } from 'vue'

/** 管理模型输入模态的即时切换与写入中状态。 */
export function useProviderModelCapabilities(
  store: AgentProviderSettingsStore,
  provider: () => ProviderView,
  model: () => ProviderModelView,
) {
  const declaredByCatalog = computed(() => model().catalogInputModalities !== undefined)
  const supportsImage = computed(() => resolveModelInputModalities(model()).includes('image'))
  const updating = ref(false)

  /**
   * 切换图片输入声明并立即写入宿主；写入失败时快照不变，勾选状态随派生回退。
   * @param enabled 是否声明支持图片输入。
   */
  async function setImageEnabled(enabled: boolean): Promise<void> {
    if (declaredByCatalog.value || updating.value) return
    const inputModalities: readonly ModelInputModality[] = enabled ? ['text', 'image'] : ['text']
    updating.value = true
    try {
      await store.setModelInputModalities(provider().id, model().id, inputModalities)
    } finally {
      updating.value = false
    }
  }

  return { supportsImage, declaredByCatalog, updating, setImageEnabled }
}
