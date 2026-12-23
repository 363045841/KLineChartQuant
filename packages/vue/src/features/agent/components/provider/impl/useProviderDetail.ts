// Provider 详情交互：连接草稿提交、模型集合操作与删除确认。
import type { ProviderModelView, ProviderView } from '@vue-src/features/agent/agent-contracts.js'
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/index.js'
import {
  type AgentProviderSettingsStore,
  isProviderConnected,
} from '@vue-src/features/agent/browser-agent/provider-settings/types.js'
import { computed, ref } from 'vue'
import { useProviderConnectionForm } from './useProviderConnectionForm.js'

/** 管理单个提供商详情页的草稿、模型命令与删除确认。 */
export function useProviderDetail(
  store: AgentProviderSettingsStore,
  provider: () => ProviderView,
  copy: () => AgentCopy,
  onDeleted: () => void,
) {
  const {
    draft,
    dirty,
    protocolOptions,
    addHeader,
    removeHeader,
    buildConnection,
    resetFromProvider,
  } = useProviderConnectionForm(provider, copy)
  const validationError = ref('')
  const deleteOpen = ref(false)
  const isConnected = computed(() => isProviderConnected(provider()))
  const catalogState = computed(() => store.catalogStates[provider().id] ?? null)

  /** 保存名称与连接草稿；成功后重置草稿并清空 API Key 输入。 */
  async function saveConnection(): Promise<void> {
    store.clearError('connection')
    validationError.value = ''
    const built = buildConnection()
    if (!built.ok) {
      validationError.value = built.message
      return
    }
    const saved = await store.saveConnection({
      providerId: provider().id,
      name: built.name,
      ...built.connection,
    })
    if (saved) resetFromProvider()
  }

  /** 丢弃连接草稿并清理连接错误。 */
  function discardConnection(): void {
    validationError.value = ''
    store.clearError('connection')
    resetFromProvider()
  }

  /** 强制刷新当前提供商的可用模型目录。 */
  function refreshModels(): void {
    void store.refreshCatalog(provider().id)
  }

  /** 根据模型启用按钮增删全局模型池成员。 */
  function toggleModel(model: ProviderModelView, enabled: boolean): void {
    store.clearError('models')
    if (enabled) void store.addModel(provider().id, model)
    else void store.removeModel(provider().id, model.id)
  }

  /** 打开删除确认弹窗。 */
  function openDelete(): void {
    store.clearError('provider')
    deleteOpen.value = true
  }

  /** 关闭删除确认弹窗并清理提供商错误。 */
  function closeDelete(): void {
    deleteOpen.value = false
    store.clearError('provider')
  }

  /** 确认删除提供商，成功后回到概览。 */
  async function confirmDelete(): Promise<void> {
    store.clearError('provider')
    const removed = await store.deleteProvider(provider().id)
    if (!removed) return
    deleteOpen.value = false
    onDeleted()
  }

  /** 响应删除弹窗的受控更新。 */
  function setDeleteOpen(open: boolean): void {
    if (open) openDelete()
    else closeDelete()
  }

  return {
    draft,
    dirty,
    protocolOptions,
    addHeader,
    removeHeader,
    validationError,
    deleteOpen,
    isConnected,
    catalogState,
    saveConnection,
    discardConnection,
    refreshModels,
    toggleModel,
    openDelete,
    closeDelete,
    confirmDelete,
    setDeleteOpen,
  }
}
