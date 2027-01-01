/**
 * Provider 域契约：宿主文档的只读投影、远端模型目录与页面可发起的命令集合。
 *
 * 页面不持有 Provider 状态：读只有一个入口 `snapshot()`，写全部是命令并返回同一口径的
 * 完整快照；跨线程载荷只含标识与普通数据，不传视图对象。
 *
 * 可用性规则只在本文件的派生函数中定义一次，宿主与页面共同消费：
 * 持久化的模型/标题选择是用户偏好，停用、删除或目录变化不会反向改写偏好。
 */
import type { ModelInputModality } from '@earendil-works/pi-ai'

/** 受支持的 OpenAI-compatible API 协议。 */
export const PROVIDER_API_PROTOCOLS = ['openai-responses', 'openai-completions'] as const

export type ProviderApiProtocol = (typeof PROVIDER_API_PROTOCOLS)[number]

/** 模型可声明的思考强度。 */
export const PROVIDER_REASONING_EFFORTS = ['high', 'medium', 'low', 'none'] as const

export type ProviderReasoningEffort = (typeof PROVIDER_REASONING_EFFORTS)[number]

/** 文本输入由所有对话模型固定支持，图片输入需要声明。 */
export const PROVIDER_INPUT_MODALITIES: readonly ModelInputModality[] = ['text', 'image']

/** Provider 未声明单次输出上限时使用的具名默认值。 */
export const DEFAULT_PROVIDER_MAX_OUTPUT_TOKENS = 16_384

/** 一个完整 Provider 模型记录；宿主归一化后同时用于持久化与页面投影。 */
export interface ProviderModelView {
  id: string
  name: string
  contextWindow?: number
  maxOutputTokens: number
  reasoningEfforts: readonly ProviderReasoningEffort[]
  defaultReasoningEffort?: ProviderReasoningEffort
  /** 最近一次目录同步声明的输入模态；未声明时为 undefined。 */
  catalogInputModalities?: readonly ModelInputModality[]
  /** 用户在能力页显式声明的输入模态；目录未声明时生效。 */
  inputModalityOverride?: readonly ModelInputModality[]
}

/** 已保存的连接设置；不含凭据。 */
export interface ProviderConnectionView {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
}

/** 一份完整提供商的只读视图；停用只隐藏，不删除配置。 */
export interface ProviderView {
  id: string
  name: string
  connection: ProviderConnectionView | null
  /** 连接版本；连接或有效凭据变化时递增，用于判定已取回的目录是否仍对应当前配置。 */
  connectionRevision: number
  credentialPresent: boolean
  /** 用户显式停用的 Provider；停用后其模型不进入任何可选池。 */
  disabled: boolean
  /** 该 Provider 已同步的全部模型。 */
  models: readonly ProviderModelView[]
  /** 用户显式停用的模型 id；可用模型为 models 与该集合的差集。 */
  disabledModelIds: readonly string[]
}

/** 全局选中的模型；跨提供商唯一标识由 providerId + modelId 组成。 */
export interface ProviderModelSelection {
  providerId: string
  modelId: string
  reasoningEffort?: ProviderReasoningEffort
}

/** 标题总结模型：跟随当前运行模型，或使用模型池中的固定模型。 */
export type TitleModelSelection =
  { kind: 'session' } | { kind: 'fixed'; providerId: string; modelId: string }

/** 全部提供商与全局模型选择的完整只读快照；页面渲染 Provider 的唯一事实来源。 */
export interface ProviderSnapshot {
  /** 宿主文档的写入版本；页面据此丢弃过期应答。 */
  revision: number
  providers: readonly ProviderView[]
  /** 有效选中模型；偏好目标不可用时为 null。 */
  selectedModel: ProviderModelSelection | null
  /** 有效会话标题总结模型；固定偏好不可用时回退为跟随运行模型。 */
  titleModel: TitleModelSelection
}

/** 可用性派生所需的最小 Provider 形状；宿主文档与页面视图都满足。 */
export interface ProviderAvailabilitySource {
  readonly id: string
  readonly disabled: boolean
  readonly models: readonly ProviderModelView[]
  readonly disabledModelIds: readonly string[]
}

/** 有效选中模型的解析结果，携带原始 Provider 与模型记录供运行时投影。 */
export interface ResolvedProviderModel<TSource extends ProviderAvailabilitySource> {
  readonly provider: TSource
  readonly model: ProviderModelView
  readonly selection: ProviderModelSelection
}

/**
 * 派生模型的有效输入模态：目录声明优先，其次用户覆盖，否则仅文本。
 * @param model 模型记录。
 * @returns 归一后的有效输入模态。
 */
export function resolveModelInputModalities(
  model: Pick<ProviderModelView, 'catalogInputModalities' | 'inputModalityOverride'>,
): readonly ModelInputModality[] {
  const declared = new Set<ModelInputModality>(
    model.catalogInputModalities ?? model.inputModalityOverride ?? [],
  )
  declared.add('text')
  return PROVIDER_INPUT_MODALITIES.filter((modality) => declared.has(modality))
}

/**
 * 判断提供商是否启用。
 * @param provider 提供商记录的停用字段。
 * @returns 未停用时为 true。
 */
export function isProviderEnabled(provider: Pick<ProviderView, 'disabled'>): boolean {
  return !provider.disabled
}

/**
 * 判断单个模型是否处于启用状态；未校验模型是否存在于目录。
 * @param provider 提供商记录。
 * @param modelId 模型 id。
 * @returns 提供商与模型均未停用时为 true。
 */
export function isModelEnabled(
  provider: Pick<ProviderView, 'disabled' | 'disabledModelIds'>,
  modelId: string,
): boolean {
  return !provider.disabled && !provider.disabledModelIds.includes(modelId)
}

/**
 * 派生单个提供商当前可用的模型集合。
 * @param provider 提供商记录。
 * @returns 停用提供商返回空集合，否则排除停用模型。
 */
export function availableProviderModels(
  provider: ProviderAvailabilitySource,
): readonly ProviderModelView[] {
  if (provider.disabled) return []
  return provider.models.filter((model) => !provider.disabledModelIds.includes(model.id))
}

/**
 * 把模型选择偏好解析为当前有效选择。
 *
 * 偏好不存在、提供商停用、模型不存在或模型停用时返回 null；思考强度偏好不受支持时
 * 派生为模型默认档位，不修改存储偏好。
 * @param providers 当前 Provider 集合。
 * @param preference 存储的模型选择偏好。
 * @returns 有效选择及其来源记录；不可用时为 null。
 */
export function resolveModelPreference<TSource extends ProviderAvailabilitySource>(
  providers: readonly TSource[],
  preference: ProviderModelSelection | null | undefined,
): ResolvedProviderModel<TSource> | null {
  if (!preference) return null
  const provider = providers.find((entry) => entry.id === preference.providerId)
  if (!provider || !isModelEnabled(provider, preference.modelId)) return null
  const model = provider.models.find((entry) => entry.id === preference.modelId)
  if (!model) return null
  const effort =
    preference.reasoningEffort !== undefined &&
    model.reasoningEfforts.includes(preference.reasoningEffort)
      ? preference.reasoningEffort
      : model.defaultReasoningEffort
  return {
    provider,
    model,
    selection: {
      providerId: provider.id,
      modelId: model.id,
      ...(effort === undefined ? {} : { reasoningEffort: effort }),
    },
  }
}

/**
 * 把标题模型偏好解析为当前有效选择；固定目标不可用时回退为跟随运行模型。
 * @param providers 当前 Provider 集合。
 * @param preference 存储的标题模型偏好。
 * @returns 有效标题模型选择。
 */
export function resolveTitleModelPreference<TSource extends ProviderAvailabilitySource>(
  providers: readonly TSource[],
  preference: TitleModelSelection,
): TitleModelSelection {
  if (preference.kind === 'session') return { kind: 'session' }
  const resolved = resolveModelPreference(providers, {
    providerId: preference.providerId,
    modelId: preference.modelId,
  })
  return resolved
    ? { kind: 'fixed', providerId: resolved.provider.id, modelId: resolved.model.id }
    : { kind: 'session' }
}

/** 新建提供商时提交的连接输入；API Key 为空表示不保存凭据。 */
export interface ProviderConnectionDraftInput {
  baseUrl: string
  headers: Record<string, string>
  protocol: ProviderApiProtocol
  apiKey?: string
}

/** 保存连接的命令输入；名称与连接一次提交，`apiKey` 留空表示保留已保存的凭据。 */
export interface ProviderConnectionInput extends ProviderConnectionDraftInput {
  providerId: string
  name: string
}

/**
 * Provider 管理 API：宿主实现、页面调用，任何行为都不得绕过。
 *
 * 命令只接收标识与普通数据；唯一触网的是 `refreshModels`，它同时把远端模型同步到本机模型集合。
 */
export interface ProviderAdmin {
  /** 读取当前完整快照。 */
  snapshot(): Promise<ProviderSnapshot>
  /** 原子新建提供商并保存其连接。 */
  createProvider(name: string, connection: ProviderConnectionDraftInput): Promise<ProviderSnapshot>
  /** 删除提供商及其凭据与模型；其他选择偏好保留，由派生层忽略失效引用。 */
  deleteProvider(providerId: string): Promise<ProviderSnapshot>
  /** 停用或启用提供商；停用只隐藏，不删除配置、凭据或模型。 */
  setProviderEnabled(providerId: string, enabled: boolean): Promise<ProviderSnapshot>
  /** 同时保存提供商名称与连接；连接或有效凭据变化时递增连接版本，模型保持不动。 */
  saveConnection(input: ProviderConnectionInput): Promise<ProviderSnapshot>
  /** 读取远端模型目录，用远端返回的模型集合替换 Provider 模型集合，并返回最新快照。 */
  refreshModels(providerId: string): Promise<ProviderSnapshot>
  /** 更新模型停用黑名单；其他选择偏好保留，由派生层忽略失效引用。 */
  setModelEnabled(providerId: string, modelId: string, enabled: boolean): Promise<ProviderSnapshot>
  /** 更新模型用户声明的输入模态；目录已声明时拒绝覆盖。 */
  setModelInputModalities(
    providerId: string,
    modelId: string,
    inputModalities: readonly ModelInputModality[],
  ): Promise<ProviderSnapshot>
  /** 选择全局运行使用的模型。 */
  selectModel(providerId: string, modelId: string): Promise<ProviderSnapshot>
  /** 设置全局选中模型的思考强度；模型未声明该档位时明确报错。 */
  setReasoningEffort(effort: ProviderReasoningEffort | undefined): Promise<ProviderSnapshot>
  /** 设置会话标题总结模型：跟随运行模型或固定模型池中的某个可用模型。 */
  selectTitleModel(selection: TitleModelSelection): Promise<ProviderSnapshot>
}
