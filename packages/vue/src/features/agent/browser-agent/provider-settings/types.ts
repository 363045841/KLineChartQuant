// Provider 设置模块契约：快照、按提供商归属的目录状态与显式命令集合。

import type {
  AgentErrorView,
  ModelInputModality,
  ProviderAdmin,
  ProviderConnectionDraftInput,
  ProviderConnectionInput,
  ProviderModelSelection,
  ProviderReasoningEffort,
  ProviderSnapshot,
  ProviderView,
  TitleModelSelection,
} from '../../agent-contracts.js'

/** 单个提供商的远端模型目录状态；记录缺失表示尚未加载。 */
export type ProviderCatalogState =
  | { phase: 'loading'; connectionRevision: number }
  | { phase: 'ready'; connectionRevision: number }
  | { phase: 'error'; connectionRevision: number; error: AgentErrorView }

/** Provider 各操作域错误；每个操作只清理并写入自己的错误槽。 */
export interface ProviderSettingsErrors {
  snapshot: AgentErrorView | null
  provider: AgentErrorView | null
  connection: AgentErrorView | null
  models: AgentErrorView | null
  titleModel: AgentErrorView | null
}

export type ProviderErrorScope = keyof ProviderSettingsErrors

/** Provider 设置页消费的领域状态与命令；表单草稿与导航状态归页面交互层。 */
export interface AgentProviderSettingsStore {
  /** 宿主文档的最近一次完整快照；Provider 数据的唯一事实来源。 */
  snapshot: ProviderSnapshot | null
  /** 按 providerId 归属的远端模型目录状态。 */
  catalogStates: Readonly<Record<string, ProviderCatalogState>>
  providerBusy: boolean
  savingConnection: boolean
  errors: Readonly<ProviderSettingsErrors>
  /** 派生：全部提供商。 */
  providers: readonly ProviderView[]
  /** 派生：全局选中模型。 */
  selectedModel: ProviderModelSelection | null
  /** 派生：会话标题总结模型选择；快照未加载时为 null。 */
  titleModel: TitleModelSelection | null
  /** 派生：全局选中模型所在的提供商已具备连接与凭据。 */
  ready: boolean

  /** 绑定当前 Workspace 的 Provider 管理 API。 */
  bindAdmin(admin: ProviderAdmin): void
  /** 读取一次完整供应商快照。 */
  load(): Promise<void>
  /** 为尚未就绪或连接版本已变化的提供商加载模型目录并同步模型集合。 */
  loadModels(): Promise<void>
  /** 强制刷新指定提供商的模型目录并用远端目录替换模型集合。 */
  refreshModels(providerId: string): Promise<void>
  /** 更新模型停用偏好；有效选择由快照派生层按当前可用性计算。 */
  setModelEnabled(providerId: string, modelId: string, enabled: boolean): Promise<boolean>
  /** 更新模型声明的输入模态；文本固定保留，图片由用户显式声明。 */
  setModelInputModalities(
    providerId: string,
    modelId: string,
    inputModalities: readonly ModelInputModality[],
  ): Promise<boolean>
  /** 原子创建提供商及其连接，返回新提供商标识。 */
  createProvider(name: string, connection: ProviderConnectionDraftInput): Promise<string | null>
  /** 删除提供商及其凭据与模型。 */
  deleteProvider(providerId: string): Promise<boolean>
  /** 停用或启用提供商；停用只隐藏，不删除配置。 */
  setProviderEnabled(providerId: string, enabled: boolean): Promise<boolean>
  /** 同时保存提供商名称与连接。 */
  saveConnection(input: ProviderConnectionInput): Promise<boolean>
  /** 选择全局运行模型。 */
  selectModel(providerId: string, modelId: string): Promise<boolean>
  /** 更新全局选中模型的思考强度。 */
  setReasoningEffort(effort: ProviderReasoningEffort | undefined): Promise<boolean>
  /** 更新会话标题总结模型选择。 */
  selectTitleModel(selection: TitleModelSelection): Promise<boolean>
  /** 清理指定操作域的错误。 */
  clearError(scope: ProviderErrorScope): void
}

/** 提供商连接与凭据均已就绪；与模型是否被选中无关。 */
export function isProviderConnected(provider: ProviderView | null): boolean {
  return Boolean(provider?.connection && provider.credentialPresent)
}
