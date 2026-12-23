/**
 * Agent Provider 设置状态：宿主快照是唯一事实，目录按提供商归属，错误按操作域隔离。
 *
 * 所有读写都经 `ProviderAdmin` 命令完成；这里不保存表单草稿，不维护激活提供商，
 * 版本落后的快照直接丢弃，连接版本变化时同步丢弃该提供商的过期目录状态。
 */

import type { Pinia } from 'pinia'
import { defineStore } from 'pinia'
import { computed, reactive, ref, shallowRef } from 'vue'
import type {
  ProviderAdmin,
  ProviderCatalogView,
  ProviderConnectionDraftInput,
  ProviderConnectionInput,
  ProviderModelView,
  ProviderReasoningEffort,
  ProviderSnapshot,
} from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import {
  type AgentProviderSettingsStore,
  isProviderConnected,
  type ProviderCatalogState,
  type ProviderErrorScope,
  providerModelBusyKey,
  type ProviderSettingsErrors,
} from '../types.js'

/** 创建 Provider 设置的初始错误槽：每个操作域独立。 */
function emptyErrors(): ProviderSettingsErrors {
  return { snapshot: null, provider: null, connection: null, models: null }
}

/** 管理单个 Agent Workspace 的 Provider 快照、目录与命令状态。 */
function setupAgentProviderSettingsStore() {
  const snapshot = shallowRef<ProviderSnapshot | null>(null)
  const catalogStates = shallowRef<Readonly<Record<string, ProviderCatalogState>>>({})
  const providerBusy = ref(false)
  const savingConnection = ref(false)
  const modelBusyKeys = shallowRef<ReadonlySet<string>>(new Set())
  const errors = reactive<ProviderSettingsErrors>(emptyErrors())
  const providers = computed(() => snapshot.value?.providers ?? [])
  const selectedModel = computed(() => snapshot.value?.selectedModel ?? null)
  const ready = computed(() => {
    const selection = selectedModel.value
    if (!selection) return false
    const provider = providers.value.find((item) => item.id === selection.providerId)
    return Boolean(
      isProviderConnected(provider ?? null) &&
        provider?.enabledModels.some((model) => model.id === selection.modelId),
    )
  })
  let admin: ProviderAdmin | undefined
  const catalogRequests = new Map<string, number>()

  /** 绑定当前 Workspace 的命令实现。 */
  function bindAdmin(provider: ProviderAdmin): void {
    admin = provider
  }

  /** 清理指定操作域的错误，不影响其他区域的反馈。 */
  function clearError(scope: ProviderErrorScope): void {
    errors[scope] = null
  }

  /** 写入单个提供商的目录状态；null 表示清理该提供商状态。 */
  function setCatalogState(providerId: string, state: ProviderCatalogState | null): void {
    const next = { ...catalogStates.value }
    if (state) next[providerId] = state
    else delete next[providerId]
    catalogStates.value = next
  }

  /** 写入已落定快照；旧版本快照与连接版本不匹配的目录状态直接丢弃。 */
  function applySnapshot(next: ProviderSnapshot): void {
    const current = snapshot.value
    if (current !== null && next.revision < current.revision) return
    snapshot.value = next
    const nextStates: Record<string, ProviderCatalogState> = {}
    for (const [providerId, state] of Object.entries(catalogStates.value)) {
      const provider = next.providers.find((item) => item.id === providerId)
      if (!provider) continue
      const revision =
        state.phase === 'ready' ? state.catalog.connectionRevision : state.connectionRevision
      if (revision === provider.connectionRevision) nextStates[providerId] = state
    }
    catalogStates.value = nextStates
  }

  /** 执行一次写命令；错误只落入对应操作域。 */
  async function write(
    scope: ProviderErrorScope,
    operation: (api: ProviderAdmin) => Promise<ProviderSnapshot>,
  ): Promise<ProviderSnapshot | undefined> {
    if (!admin) return undefined
    errors[scope] = null
    try {
      const next = await operation(admin)
      applySnapshot(next)
      return next
    } catch (caught) {
      errors[scope] = toAgentErrorView(caught)
      return undefined
    }
  }

  /** 标记/解除模型命令忙碌状态。 */
  function setModelBusy(providerId: string, modelId: string, busy: boolean): void {
    const key = providerModelBusyKey(providerId, modelId)
    const next = new Set(modelBusyKeys.value)
    if (busy) next.add(key)
    else next.delete(key)
    modelBusyKeys.value = next.size > 0 ? next : new Set()
  }

  /** 读取一次完整快照。 */
  async function load(): Promise<void> {
    await write('snapshot', (api) => api.snapshot())
  }

  /** 拉取指定提供商的远端可用模型目录，只接受当前连接版本的应答。 */
  async function loadCatalog(providerId: string): Promise<void> {
    if (!admin) return
    const provider = snapshot.value?.providers.find((item) => item.id === providerId)
    if (!provider?.connection) return
    const revision = provider.connectionRevision
    const request = (catalogRequests.get(providerId) ?? 0) + 1
    catalogRequests.set(providerId, request)
    setCatalogState(providerId, { phase: 'loading', connectionRevision: revision })
    try {
      const next = await admin.refreshCatalog(providerId)
      if (catalogRequests.get(providerId) !== request) return
      const latest = snapshot.value?.providers.find((item) => item.id === providerId)
      if (!latest || latest.connectionRevision !== revision) return
      const catalog: ProviderCatalogView = next
      setCatalogState(providerId, { phase: 'ready', catalog })
    } catch (caught) {
      if (catalogRequests.get(providerId) !== request) return
      const latest = snapshot.value?.providers.find((item) => item.id === providerId)
      if (!latest || latest.connectionRevision !== revision) return
      setCatalogState(providerId, {
        phase: 'error',
        connectionRevision: revision,
        error: toAgentErrorView(caught),
      })
    }
  }

  /** 加载所有尚未就绪的提供商目录；失败状态等待用户显式重试。 */
  async function loadCatalogs(): Promise<void> {
    const targets = providers.value.filter((provider) => {
      if (!provider.connection) return false
      const state = catalogStates.value[provider.id]
      if (!state) return true
      if (state.phase === 'loading') return false
      if (state.phase === 'error') return false
      return state.catalog.connectionRevision !== provider.connectionRevision
    })
    await Promise.all(targets.map((provider) => loadCatalog(provider.id)))
  }

  /** 强制刷新指定提供商的可用模型目录。 */
  async function refreshCatalog(providerId: string): Promise<void> {
    await loadCatalog(providerId)
  }

  /** 原子创建提供商及其连接，返回新提供商标识。 */
  async function createProvider(
    name: string,
    connection: ProviderConnectionDraftInput,
  ): Promise<string | null> {
    providerBusy.value = true
    try {
      const previousIds = new Set(providers.value.map((provider) => provider.id))
      const next = await write('provider', (api) => api.createProvider(name, connection))
      if (!next) return null
      return next.providers.find((provider) => !previousIds.has(provider.id))?.id ?? null
    } finally {
      providerBusy.value = false
    }
  }

  /** 删除提供商及其凭据与启用模型。 */
  async function deleteProvider(providerId: string): Promise<boolean> {
    providerBusy.value = true
    try {
      const next = await write('provider', (api) => api.deleteProvider(providerId))
      if (!next) return false
      setCatalogState(providerId, null)
      catalogRequests.delete(providerId)
      return true
    } finally {
      providerBusy.value = false
    }
  }

  /** 同时保存提供商名称与连接。 */
  async function saveConnection(input: ProviderConnectionInput): Promise<boolean> {
    savingConnection.value = true
    try {
      return Boolean(await write('connection', (api) => api.saveConnection(input)))
    } finally {
      savingConnection.value = false
    }
  }

  /** 执行模型命令并在集合上避免同模型并发提交。 */
  async function runModelCommand(
    providerId: string,
    modelId: string,
    operation: (api: ProviderAdmin) => Promise<ProviderSnapshot>,
  ): Promise<boolean> {
    if (!admin || modelBusyKeys.value.has(providerModelBusyKey(providerId, modelId))) return false
    setModelBusy(providerId, modelId, true)
    try {
      return Boolean(await write('models', operation))
    } finally {
      setModelBusy(providerId, modelId, false)
    }
  }

  /** 把模型加入指定提供商的启用模型集合。 */
  function addModel(providerId: string, model: ProviderModelView): Promise<boolean> {
    return runModelCommand(providerId, model.id, (api) => api.addModel(providerId, model))
  }

  /** 从指定提供商的启用模型集合移除模型。 */
  function removeModel(providerId: string, modelId: string): Promise<boolean> {
    return runModelCommand(providerId, modelId, (api) => api.removeModel(providerId, modelId))
  }

  /** 选择全局运行模型。 */
  function selectModel(providerId: string, modelId: string): Promise<boolean> {
    return runModelCommand(providerId, modelId, (api) => api.selectModel(providerId, modelId))
  }

  /** 更新全局选中模型的思考强度。 */
  function setReasoningEffort(effort: ProviderReasoningEffort | undefined): Promise<boolean> {
    const selection = selectedModel.value
    if (!selection) return Promise.resolve(false)
    return runModelCommand(selection.providerId, selection.modelId, (api) =>
      api.setReasoningEffort(effort),
    )
  }

  return {
    snapshot,
    catalogStates,
    providerBusy,
    savingConnection,
    modelBusyKeys,
    errors,
    providers,
    selectedModel,
    ready,
    bindAdmin,
    load,
    loadCatalogs,
    refreshCatalog,
    createProvider,
    deleteProvider,
    saveConnection,
    addModel,
    removeModel,
    selectModel,
    setReasoningEffort,
    clearError,
  }
}

/** 管理单个 Agent Workspace 的 Provider 设置；返回契约受公共接口约束。 */
export const useAgentProviderSettingsStore: (
  pinia?: Pinia,
) => AgentProviderSettingsStore = defineStore('agent-provider-settings', setupAgentProviderSettingsStore)
