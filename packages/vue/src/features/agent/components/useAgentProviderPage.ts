// 供应商页的行内配置编辑、模型投影和连接提交。
import { computed, shallowRef, ref } from 'vue'
import { PROVIDER_API_PROTOCOLS, type ProviderApiProtocol } from '../agent-contracts.js'
import type { AgentCopy } from '../agent-copy/impl/agent-copy.js'
import type { AgentProviderSettingsStore, ProviderDraft } from '../browser-agent/provider-settings/types.js'
import type { AgentListRowMode } from './agent-row/types.js'

type ProfileEditor =
  | { mode: 'create' }
  | { mode: 'rename' | 'delete'; id: string }

/** 直接从 Provider 快照读取配置和模型，页面仅持有表单交互状态。 */
export function useAgentProviderPage(store: AgentProviderSettingsStore, copy: () => AgentCopy) {
  const editor = shallowRef<ProfileEditor | null>(null)
  const name = ref('')
  const search = ref('')
  const protocols = computed(() => {
    const text = copy()
    const labels: Record<ProviderApiProtocol, string> = {
      'openai-completions': text.openAiCompletions,
      'openai-responses': text.openAiResponses,
    }
    return PROVIDER_API_PROTOCOLS.map((value) => ({ value, label: labels[value] }))
  })
  const models = computed(() => {
    const catalog = store.catalog
    const available = new Map(catalog?.models.map((model) => [model.id, model]))
    const entries = [...available.values(), ...store.models.filter((model) => !available.has(model.id))]
    const query = search.value.trim().toLowerCase()
    return entries.filter((model) => model.name.toLowerCase().includes(query)).map((model) => ({
      model,
      offline: catalog !== null && !available.has(model.id),
    }))
  })

  /** 返回指定配置行的编辑模式。 */
  function rowMode(id: string): AgentListRowMode {
    const target = editor.value
    return target && target.mode !== 'create' && target.id === id ? target.mode : 'idle'
  }

  /** 开始一项配置编辑，重命名时带入现有名称。 */
  function editProfile(target: ProfileEditor, currentName = ''): void {
    store.clearProfileNameError()
    name.value = currentName
    editor.value = target
  }

  /** 关闭行内编辑并清除名称校验。 */
  function cancelEdit(): void {
    editor.value = null
    store.clearProfileNameError()
  }

  /** 提交配置名称，失败时保留当前编辑。 */
  async function submitName(value: string): Promise<void> {
    const target = editor.value
    if (!target || target.mode === 'delete') return
    const saved = target.mode === 'create' ? await store.createProfile(value) : await store.renameProfile(target.id, value)
    if (saved && editor.value === target) cancelEdit()
  }

  /** 删除用户确认的配置。 */
  function deleteProfile(id: string): void {
    cancelEdit()
    void store.deleteProfile(id)
  }

  /** 在输入控件的提交边界一次提交连接。 */
  function changeField(field: 'baseUrl' | 'apiKey' | 'headers', value: ProviderDraft[typeof field]): void {
    store.draft[field] = value
    void store.saveConnection()
  }

  /** 使用既有协议契约从选项值提交连接。 */
  function changeProtocol(value: string): void {
    const protocol = PROVIDER_API_PROTOCOLS.find((candidate) => candidate === value)
    if (!protocol) return
    store.setProtocol(protocol)
    void store.saveConnection()
  }

  /** 模型加入和移除都交由 Provider 宿主保存。 */
  function setModel(id: string, enabled: boolean): void {
    if (enabled) {
      const model = store.catalog?.models.find((entry) => entry.id === id)
      if (model) void store.addModel(model)
    } else {
      void store.removeModel(id)
    }
  }

  return { editor, name, search, protocols, models, rowMode, editProfile, cancelEdit, submitName, deleteProfile, changeField, changeProtocol, setModel }
}
