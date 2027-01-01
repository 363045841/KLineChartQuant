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
  ModelInputModality,
  ProviderAdmin,
  ProviderConnectionDraftInput,
  ProviderConnectionInput,
  ProviderReasoningEffort,
  ProviderSnapshot,
  TitleModelSelection,
} from '../../../agent-contracts.js'
import { toAgentErrorView } from '../../../agent-error-view.js'
import {
  type AgentProviderSettingsStore,
  isProviderConnected,
  type ProviderCatalogState,
  type ProviderErrorScope,
  type ProviderSettingsErrors,
} from '../types.js'

/** 创建 Provider 设置的初始错误槽：每个操作域独立。 */
function emptyErrors(): ProviderSettingsErrors {
  return { snapshot: null, provider: null, connection: null, models: null, titleModel: null }
}

/** 管理单个 Agent Workspace 的 Provider 快照、目录与命令状态。 */
function setupAgentProviderSettingsStore() {
  const snapshot = shallowRef<ProviderSnapshot | null>(null)
  const catalogStates = shallowRef<Readonly<Record<string, ProviderCatalogState>>>({})
  const providerBusy = ref(false)
  const savingConnection = ref(false)
  const errors = reactive<ProviderSettingsErrors>(emptyErrors())
  const providers = computed(() => snapshot.value?.providers ?? [])
  const selectedModel = computed(() => snapshot.value?.selectedModel ?? null)
  const titleModel = computed<TitleModelSelection | null>(() => snapshot.value?.titleModel ?? null)
  const ready = computed(() => {
    const selection = selectedModel.value
    if (!selection) return false
    const provider = providers.value.find((item) => item.id === selection.providerId)
    return isProviderConnected(provider ?? null)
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
      if (
        !provider ||
        provider.disabled ||
        state.connectionRevision !== provider.connectionRevision
      )
        continue
      nextStates[providerId] = state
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

  /** 读取一次完整快照。 */
  async function load(): Promise<void> {
    await write('snapshot', (api) => api.snapshot())
  }

  /** 判断一次异步目录结果是否仍对应当前 Provider 状态；这是目录缓存落定的唯一有效性边界。 */
  function isCurrentCatalogRun(
    providerId: string,
    connectionRevision: number,
    request: number,
  ): boolean {
    if (catalogRequests.get(providerId) !== request) return false
    const provider = snapshot.value?.providers.find((item) => item.id === providerId)
    return Boolean(
      provider?.connection &&
        !provider.disabled &&
        provider.connectionRevision === connectionRevision,
    )
  }

  /** 刷新单个提供商的模型目录，用返回快照同步全部模型并记录目录状态。 */
  async function loadProviderModels(providerId: string): Promise<void> {
    if (!admin) return
    const provider = snapshot.value?.providers.find((item) => item.id === providerId)
    if (!provider?.connection || provider.disabled) return
    const revision = provider.connectionRevision
    const request = (catalogRequests.get(providerId) ?? 0) + 1
    catalogRequests.set(providerId, request)
    setCatalogState(providerId, { phase: 'loading', connectionRevision: revision })
    try {
      const next = await admin.refreshModels(providerId)
      if (catalogRequests.get(providerId) !== request) return
      applySnapshot(next)
      if (!isCurrentCatalogRun(providerId, revision, request)) return
      setCatalogState(providerId, { phase: 'ready', connectionRevision: revision })
    } catch (caught) {
      if (!isCurrentCatalogRun(providerId, revision, request)) return
      setCatalogState(providerId, {
        phase: 'error',
        connectionRevision: revision,
        error: toAgentErrorView(caught),
      })
    }
  }

  /** 加载所有尚未就绪或连接版本已变化的提供商模型目录。 */
  async function loadModels(): Promise<void> {
    const targets = providers.value.filter((provider) => {
      if (provider.disabled || !provider.connection) return false
      const state = catalogStates.value[provider.id]
      if (!state) return true
      if (state.phase !== 'ready') return false
      return state.connectionRevision !== provider.connectionRevision
    })
    await Promise.all(targets.map((provider) => loadProviderModels(provider.id)))
  }

  /** 强制刷新指定提供商的模型目录。 */
  async function refreshModels(providerId: string): Promise<void> {
    await loadProviderModels(providerId)
  }

  /** 更新模型停用偏好；不清理或改写其他选择状态。 */
  async function setModelEnabled(
    providerId: string,
    modelId: string,
    enabled: boolean,
  ): Promise<boolean> {
    return Boolean(
      await write('models', (api) => api.setModelEnabled(providerId, modelId, enabled)),
    )
  }

  /** 更新模型声明的输入模态。 */
  async function setModelInputModalities(
    providerId: string,
    modelId: string,
    inputModalities: readonly ModelInputModality[],
  ): Promise<boolean> {
    return Boolean(
      await write('models', (api) =>
        api.setModelInputModalities(providerId, modelId, inputModalities),
      ),
    )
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

  /** 删除提供商及其凭据与模型。 */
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

  /** 停用或启用提供商；停用只写停用标记。 */
  async function setProviderEnabled(providerId: string, enabled: boolean): Promise<boolean> {
    providerBusy.value = true
    try {
      return Boolean(await write('provider', (api) => api.setProviderEnabled(providerId, enabled)))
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

  /** 选择全局运行模型。 */
  async function selectModel(providerId: string, modelId: string): Promise<boolean> {
    return Boolean(await write('models', (api) => api.selectModel(providerId, modelId)))
  }

  /** 更新全局选中模型的思考强度。 */
  async function setReasoningEffort(effort: ProviderReasoningEffort | undefined): Promise<boolean> {
    const selection = selectedModel.value
    if (!selection) return false
    return Boolean(await write('models', (api) => api.setReasoningEffort(effort)))
  }

  /** 更新会话标题总结模型选择。 */
  async function selectTitleModel(selection: TitleModelSelection): Promise<boolean> {
    return Boolean(await write('titleModel', (api) => api.selectTitleModel(selection)))
  }

  return {
    snapshot,
    catalogStates,
    providerBusy,
    savingConnection,
    errors,
    providers,
    selectedModel,
    titleModel,
    ready,
    bindAdmin,
    load,
    loadModels,
    refreshModels,
    setModelEnabled,
    setModelInputModalities,
    createProvider,
    deleteProvider,
    setProviderEnabled,
    saveConnection,
    selectModel,
    setReasoningEffort,
    selectTitleModel,
    clearError,
  }
}

/** 管理单个 Agent Workspace 的 Provider 设置；返回契约受公共接口约束。 */
export const useAgentProviderSettingsStore: (pinia?: Pinia) => AgentProviderSettingsStore =
  defineStore('agent-provider-settings', setupAgentProviderSettingsStore)
