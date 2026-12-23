// Provider 设置模块契约：快照、按提供商归属的目录状态与显式命令集合。

import type {
  AgentErrorView,
  ProviderAdmin,
  ProviderCatalogView,
  ProviderConnectionDraftInput,
  ProviderConnectionInput,
  ProviderModelSelection,
  ProviderModelView,
  ProviderReasoningEffort,
  ProviderSnapshot,
  ProviderView,
} from '../../agent-contracts.js'

/** 单个提供商的远端可用模型目录状态；记录缺失表示尚未加载。 */
export type ProviderCatalogState =
  | { phase: 'loading'; connectionRevision: number }
  | { phase: 'ready'; catalog: ProviderCatalogView }
  | { phase: 'error'; connectionRevision: number; error: AgentErrorView }

/** Provider 各操作域错误；每个操作只清理并写入自己的错误槽。 */
export interface ProviderSettingsErrors {
  snapshot: AgentErrorView | null
  provider: AgentErrorView | null
  connection: AgentErrorView | null
  models: AgentErrorView | null
}

export type ProviderErrorScope = keyof ProviderSettingsErrors

/** Provider 设置页消费的领域状态与命令；表单草稿与导航状态归页面交互层。 */
export interface AgentProviderSettingsStore {
  /** 宿主文档的最近一次完整快照；Provider 数据的唯一事实来源。 */
  snapshot: ProviderSnapshot | null
  /** 按 providerId 归属的可用模型目录状态。 */
  catalogStates: Readonly<Record<string, ProviderCatalogState>>
  providerBusy: boolean
  savingConnection: boolean
  /** 正在执行增删或选择命令的模型键集合。 */
  modelBusyKeys: ReadonlySet<string>
  errors: Readonly<ProviderSettingsErrors>
  /** 派生：全部提供商。 */
  providers: readonly ProviderView[]
  /** 派生：全局选中模型。 */
  selectedModel: ProviderModelSelection | null
  /** 派生：全局选中模型所在的提供商已具备连接与凭据。 */
  ready: boolean

  /** 绑定当前 Workspace 的 Provider 管理 API。 */
  bindAdmin(admin: ProviderAdmin): void
  /** 读取一次完整供应商快照。 */
  load(): Promise<void>
  /** 加载所有尚未就绪的提供商可用模型目录。 */
  loadCatalogs(): Promise<void>
  /** 强制刷新指定提供商的可用模型目录。 */
  refreshCatalog(providerId: string): Promise<void>
  /** 原子创建提供商及其连接，返回新提供商标识。 */
  createProvider(name: string, connection: ProviderConnectionDraftInput): Promise<string | null>
  /** 删除提供商及其凭据与启用模型。 */
  deleteProvider(providerId: string): Promise<boolean>
  /** 同时保存提供商名称与连接。 */
  saveConnection(input: ProviderConnectionInput): Promise<boolean>
  /** 把模型加入指定提供商的启用模型集合。 */
  addModel(providerId: string, model: ProviderModelView): Promise<boolean>
  /** 从指定提供商的启用模型集合移除模型。 */
  removeModel(providerId: string, modelId: string): Promise<boolean>
  /** 选择全局运行模型。 */
  selectModel(providerId: string, modelId: string): Promise<boolean>
  /** 更新全局选中模型的思考强度。 */
  setReasoningEffort(effort: ProviderReasoningEffort | undefined): Promise<boolean>
  /** 清理指定操作域的错误。 */
  clearError(scope: ProviderErrorScope): void
}

/** 提供商连接与凭据均已就绪；与模型是否被选中无关。 */
export function isProviderConnected(provider: ProviderView | null): boolean {
  return Boolean(provider?.connection && provider.credentialPresent)
}

/** 可用模型目录已就绪时返回数量，未加载或失败时返回 null。 */
export function providerAvailableModelCount(
  state: ProviderCatalogState | undefined,
): number | null {
  return state?.phase === 'ready' ? state.catalog.availableModels.length : null
}

/** 模型命令的忙碌键，用于区分提供商与模型。 */
export function providerModelBusyKey(providerId: string, modelId: string): string {
  return `${providerId}:${modelId}`
}
