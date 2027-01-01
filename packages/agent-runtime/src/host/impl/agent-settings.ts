/**
 * 宿主设置文档的唯一实现：当前版本文档校验、只读投影与原子写入。
 *
 * 文档只存在于宿主（Worker）的内存与 IndexedDB/文件：提供商配置、模型、
 * 工具禁用集合、搜索来源与凭据都不经过页面。读到的永远是本模块产出的投影，而不是可变文档。
 */

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import type { ModelInputModality } from '@earendil-works/pi-ai'
import { AgentRuntimeError } from '../../contracts/errors.js'
import {
  DEFAULT_PROVIDER_MAX_OUTPUT_TOKENS,
  PROVIDER_API_PROTOCOLS,
  PROVIDER_INPUT_MODALITIES,
  PROVIDER_REASONING_EFFORTS,
  type ProviderApiProtocol,
  type ProviderModelSelection,
  type ProviderModelView,
  type ProviderReasoningEffort,
  type ProviderSnapshot,
  type TitleModelSelection,
  isModelEnabled,
  resolveModelInputModalities,
  resolveModelPreference,
  resolveTitleModelPreference,
} from '../../contracts/provider.js'
import { type WebSearchProviderSnapshot, type WebSearchSelection } from '../../contracts/web-search.js'
import type { OpenAiCompatibleProviderSettings } from '../../provider-openai-compatible/types.js'
import type { WebSearchCredential, WebSearchRuntimeSettings } from '../../search/types.js'
import { findWebSearchProvider, WEB_SEARCH_PROVIDERS } from '../../search/web-search-providers.js'
import type {
  AgentProvider,
  AgentProviderConnection,
  AgentSettings,
  AgentSettingsDocument,
  AgentSettingsStorage,
} from '../settings.js'

/** 当前设置文档版本；只接受当前版本与 v1/v2 → v3 → v8 → v9 → v10 → v11、v7 → v8 → v9 → v10 → v11 迁移链，结构变化时递增。 */
const AGENT_SETTINGS_VERSION = 11

/** 新装用户的空文档。 */
export function createEmptyAgentSettingsDocument(): AgentSettingsDocument {
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: 0,
    providers: [],
    titleModelPreference: { kind: 'session' },
    disabledTools: [],
    webSearchSelection: { kind: 'any' },
    webSearchProviders: [],
  }
}

/** 解析失败统一抛出可展示错误，不尝试修补输入。 */
function invalid(message: string): AgentRuntimeError {
  return new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD, message)
}

/** 判定值是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 读取必填字符串。 */
function requireString(value: unknown, field: string): string {
  if (typeof value !== 'string') throw invalid(`Agent settings field "${field}" must be a string.`)
  return value
}

/** 读取必填的非负整数。 */
function requireCount(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
    throw invalid(`Agent settings field "${field}" must be a non-negative integer.`)
  return value
}

/** 读取必填的正整数。 */
function requirePositiveInteger(value: unknown, field: string): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value <= 0)
    throw invalid(`Agent settings field "${field}" must be a positive integer.`)
  return value
}

/** 读取数组字段。 */
function requireArray(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw invalid(`Agent settings field "${field}" must be an array.`)
  return value
}

/** 校验并复制请求头表；空对象与缺失等价。 */
export function normalizeProviderHeaders(
  value: unknown,
  field = 'headers',
): Record<string, string> {
  if (value === undefined) return {}
  if (!isRecord(value)) throw invalid(`Agent settings field "${field}" must be an object.`)
  const headers: Record<string, string> = {}
  for (const [name, header] of Object.entries(value)) {
    if (!name.trim() || typeof header !== 'string')
      throw invalid(`Agent settings field "${field}" must map header names to strings.`)
    headers[name] = header
  }
  return headers
}

/** 校验并规范化提供商名称。 */
export function normalizeProviderName(value: unknown): string {
  const name = requireString(value, 'provider.name').trim()
  if (!name) throw invalid('The Provider name is required.')
  return name
}

/** 校验协议取值。 */
function normalizeProtocol(value: unknown, field: string): ProviderApiProtocol {
  const protocol = PROVIDER_API_PROTOCOLS.find((candidate) => candidate === value)
  if (protocol === undefined)
    throw invalid(`Agent settings field "${field}" has an unsupported API protocol.`)
  return protocol
}

/** 校验协议取值；命令入口复用文档规则。 */
export function normalizeProviderProtocol(value: unknown): ProviderApiProtocol {
  return normalizeProtocol(value, 'connection.protocol')
}

/** 校验思考强度取值；undefined 表示不声明。 */
function normalizeEffort(value: unknown, field: string): ProviderReasoningEffort | undefined {
  if (value === undefined) return undefined
  const effort = PROVIDER_REASONING_EFFORTS.find((candidate) => candidate === value)
  if (effort === undefined)
    throw invalid(`Agent settings field "${field}" has an unsupported reasoning effort.`)
  return effort
}

/** 校验思考强度列表。 */
function normalizeEfforts(value: unknown, field: string): ProviderReasoningEffort[] {
  return requireArray(value, field).map((entry, index) => {
    const effort = normalizeEffort(entry, `${field}[${index}]`)
    if (effort === undefined) throw invalid(`Agent settings field "${field}" must not be empty.`)
    return effort
  })
}

/**
 * 校验模型输入模态；文本固定保留，图片由目录或用户声明决定。
 * @param value 待校验的模态列表。
 * @param field 错误定位前缀。
 * @returns 规范化的模态列表，按 text、image 固定顺序排列。
 */
export function normalizeModelInputModalities(
  value: unknown,
  field = 'inputModalities',
): ModelInputModality[] {
  const entries = requireArray(value, field)
  const seen = new Set<ModelInputModality>()
  for (const [index, entry] of entries.entries()) {
    const modality = PROVIDER_INPUT_MODALITIES.find((candidate) => candidate === entry)
    if (modality === undefined) {
      throw invalid(`Agent settings field "${field}[${index}]" is not a supported input modality.`)
    }
    if (seen.has(modality)) {
      throw invalid(`Agent settings field "${field}" contains duplicate modality "${modality}".`)
    }
    seen.add(modality)
  }
  if (!seen.has('text')) {
    throw invalid(`Agent settings field "${field}" must include text input.`)
  }
  return PROVIDER_INPUT_MODALITIES.filter((modality) => seen.has(modality))
}

/**
 * 校验模型记录。
 *
 * @param value 页面、目录或文档提供的模型记录
 * @param field 错误定位前缀
 * @returns 可持久化的模型记录
 */
export function normalizeProviderModel(value: unknown, field = 'model'): ProviderModelView {
  if (!isRecord(value)) throw invalid('The Provider model must be an object.')
  const id = requireString(value.id, `${field}.id`)
  if (!id) throw invalid('The Provider model id is required.')
  const reasoningEfforts = normalizeEfforts(
    value.reasoningEfforts ?? [],
    `${field}.reasoningEfforts`,
  )
  const defaultReasoningEffort = normalizeEffort(
    value.defaultReasoningEffort,
    `${field}.defaultReasoningEffort`,
  )
  if (defaultReasoningEffort !== undefined && !reasoningEfforts.includes(defaultReasoningEffort))
    throw invalid('The default reasoning effort must be one of the declared efforts.')
  return {
    id,
    name: requireString(value.name, `${field}.name`),
    maxOutputTokens:
      value.maxOutputTokens === undefined
        ? DEFAULT_PROVIDER_MAX_OUTPUT_TOKENS
        : requirePositiveInteger(value.maxOutputTokens, `${field}.maxOutputTokens`),
    reasoningEfforts,
    ...(value.contextWindow === undefined
      ? {}
      : { contextWindow: requirePositiveInteger(value.contextWindow, `${field}.contextWindow`) }),
    ...(defaultReasoningEffort === undefined ? {} : { defaultReasoningEffort }),
    ...(value.catalogInputModalities === undefined
      ? {}
      : {
          catalogInputModalities: normalizeModelInputModalities(
            value.catalogInputModalities,
            `${field}.catalogInputModalities`,
          ),
        }),
    ...(value.inputModalityOverride === undefined
      ? {}
      : {
          inputModalityOverride: normalizeModelInputModalities(
            value.inputModalityOverride,
            `${field}.inputModalityOverride`,
          ),
        }),
  }
}

/** 解析一条连接；缺失表示尚未保存连接。 */
function parseConnection(value: unknown, field: string): AgentProviderConnection | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) throw invalid(`Agent settings field "${field}" must be an object.`)
  return {
    baseUrl: requireString(value.baseUrl, `${field}.baseUrl`),
    headers: normalizeProviderHeaders(value.headers, `${field}.headers`),
    protocol: normalizeProtocol(value.protocol, `${field}.protocol`),
  }
}

/** 解析 Provider 的模型集合；id 重复直接失败。 */
function parseModels(value: unknown, field: string): ProviderModelView[] {
  const entries = requireArray(value, field).map((entry, index) =>
    normalizeProviderModel(entry, `${field}[${index}]`),
  )
  const ids = new Set<string>()
  for (const entry of entries) {
    if (ids.has(entry.id)) {
      throw invalid(`Agent settings field "${field}" contains duplicate model id "${entry.id}".`)
    }
    ids.add(entry.id)
  }
  return entries
}

/**
 * 解析模型停用偏好；只要求非空字符串且不重复，不校验模型当前是否存在。
 * @param value 原始停用集合。
 * @param field 错误定位前缀。
 * @returns 去重后的停用模型 id 列表。
 */
function parseDisabledModelIds(value: unknown, field: string): string[] {
  const ids = requireArray(value, field).map((entry, index) =>
    requireString(entry, `${field}[${index}]`),
  )
  const seen = new Set<string>()
  for (const id of ids) {
    if (seen.has(id)) {
      throw invalid(`Agent settings field "${field}" contains duplicate model id "${id}".`)
    }
    seen.add(id)
  }
  return ids
}

/** 解析当前版本提供商条目。 */
function parseProvider(value: unknown, index: number): AgentProvider {
  const field = `providers[${index}]`
  if (!isRecord(value)) throw invalid(`Agent settings field "${field}" must be an object.`)
  const id = requireString(value.id, `${field}.id`).trim()
  if (!id) throw invalid(`Agent settings field "${field}.id" must be non-empty.`)
  if (typeof value.disabled !== 'boolean') {
    throw invalid(`Agent settings field "${field}.disabled" must be a boolean.`)
  }
  const models = parseModels(value.models, `${field}.models`)
  return {
    id,
    name: normalizeProviderName(value.name),
    apiKey: requireString(value.apiKey, `${field}.apiKey`),
    connectionRevision: requireCount(value.connectionRevision, `${field}.connectionRevision`),
    disabled: value.disabled,
    models,
    disabledModelIds: parseDisabledModelIds(
      value.disabledModelIds,
      `${field}.disabledModelIds`,
    ),
    ...(value.connection === undefined
      ? {}
      : { connection: parseConnection(value.connection, `${field}.connection`) }),
  }
}

/**
 * 解析模型选择偏好；只校验形状与枚举，不校验目标当前可用。
 * @param value 原始偏好。
 * @returns 规范化偏好；缺省为 undefined。
 */
function parseModelPreference(value: unknown): ProviderModelSelection | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) throw invalid('Agent settings field "modelPreference" must be an object.')
  const providerId = requireString(value.providerId, 'modelPreference.providerId')
  const modelId = requireString(value.modelId, 'modelPreference.modelId')
  const reasoningEffort = normalizeEffort(value.reasoningEffort, 'modelPreference.reasoningEffort')
  return {
    providerId,
    modelId,
    ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
  }
}

/**
 * 解析持久化的标题模型偏好；只校验形状，不校验目标当前可用。
 * @param value 原始偏好。
 * @param field 错误定位前缀。
 * @returns 规范化偏好。
 */
function parseTitleModelPreference(
  value: unknown,
  field = 'titleModelPreference',
): TitleModelSelection {
  if (!isRecord(value)) throw invalid(`Agent settings field "${field}" must be an object.`)
  if (value.kind === 'session') return { kind: 'session' }
  if (value.kind !== 'fixed') {
    throw invalid(`Agent settings field "${field}.kind" must be "session" or "fixed".`)
  }
  return {
    kind: 'fixed',
    providerId: requireString(value.providerId, `${field}.providerId`),
    modelId: requireString(value.modelId, `${field}.modelId`),
  }
}

/**
 * 校验用户主动选择的标题模型；固定模型必须指向当前可用的池内模型。
 * @param value 待校验的选择。
 * @param providers 当前全部 Provider。
 * @param field 错误定位前缀。
 * @returns 规范化的选择。
 */
export function normalizeTitleModelSelection(
  value: unknown,
  providers: readonly AgentProvider[],
  field = 'titleModel',
): TitleModelSelection {
  const selection = parseTitleModelPreference(value, field)
  if (selection.kind === 'session') return selection
  const provider = providers.find((entry) => entry.id === selection.providerId)
  if (!provider)
    throw invalid(`Agent settings field "${field}.providerId" does not match a Provider.`)
  const model = provider.models.find((entry) => entry.id === selection.modelId)
  if (!model)
    throw invalid(`Agent settings field "${field}.modelId" is not in the Provider models.`)
  if (!isModelEnabled(provider, selection.modelId))
    throw invalid(`Agent settings field "${field}.modelId" is disabled by the Provider.`)
  return selection
}

/** 解析禁用集合；缺省表示没有禁用任何工具。 */
function parseDisabledTools(value: unknown): string[] {
  if (value === undefined) return []
  return requireArray(value, 'disabledTools').map((entry, index) =>
    requireString(entry, `disabledTools[${index}]`),
  )
}

/** 解析网络搜索凭据列表；未知 id、id 重复或字段类型错误直接失败。 */
function parseWebSearchProviders(value: unknown): WebSearchCredential[] {
  const entries = requireArray(value, 'webSearchProviders').map((entry, index) => {
    const field = `webSearchProviders[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const id = requireString(entry.id, `${field}.id`).trim()
    if (!id) throw invalid(`Agent settings field "${field}.id" must be non-empty.`)
    if (!findWebSearchProvider(id)) {
      throw invalid(`Agent settings field "${field}.id" is not a supported web search provider.`)
    }
    return { id, apiKey: requireString(entry.apiKey, `${field}.apiKey`) }
  })
  const ids = new Set<string>()
  for (const entry of entries) {
    if (ids.has(entry.id)) {
      throw invalid(
        `Agent settings field "webSearchProviders" contains duplicate id "${entry.id}".`,
      )
    }
    ids.add(entry.id)
  }
  return entries
}

/** 复制搜索来源选择，避免页面或运行时持有文档内部引用。 */
function cloneWebSearchSelection(selection: WebSearchSelection): WebSearchSelection {
  return selection.kind === 'provider'
    ? { kind: 'provider', providerId: selection.providerId }
    : { kind: 'any' }
}

/** 解析网络搜索来源偏好；只校验形状，当前凭据是否可用由派生与运行时检查。 */
function parseWebSearchSelection(value: unknown): WebSearchSelection {
  if (!isRecord(value))
    throw invalid('Agent settings field "webSearchSelection" must be an object.')
  if (value.kind === 'any') return { kind: 'any' }
  if (value.kind !== 'provider') {
    throw invalid('Agent settings field "webSearchSelection.kind" must be "any" or "provider".')
  }
  const providerId = requireString(value.providerId, 'webSearchSelection.providerId').trim()
  if (!findWebSearchProvider(providerId)) {
    throw invalid(
      'Agent settings field "webSearchSelection.providerId" does not match a web search provider.',
    )
  }
  return { kind: 'provider', providerId }
}

/** 为没有稳定标识的旧配置生成 Provider id。 */
function defaultCreateProviderId(): string {
  return `pf_${crypto.randomUUID()}`
}

/**
 * 把 v1 / v2 文档迁移为 v3：旧模型池按配置名称分发到各配置的模型集合，
 * 配置上的设置副本只保留模型身份与思考强度。
 *
 * @param value v1 / v2 文档对象
 * @param createId 为旧配置生成标识
 * @returns v3 结构的待校验文档
 */
function migrateLegacyDocument(
  value: Record<string, unknown>,
  createId: () => string,
): Record<string, unknown> {
  const pool = requireArray(value.modelPool, 'modelPool').map((entry, index) => {
    const field = `modelPool[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    return {
      provider: requireString(entry.provider, `${field}.provider`),
      model: normalizeProviderModel(entry, field),
    }
  })
  const profiles = requireArray(value.profiles, 'profiles').map((profile, index) => {
    const field = `profiles[${index}]`
    if (!isRecord(profile)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const name = normalizeProviderName(profile.name)
    if (typeof profile.active !== 'boolean') {
      throw invalid(`Agent settings field "${field}.active" must be a boolean.`)
    }
    const models = pool.filter((entry) => entry.provider === name).map((entry) => entry.model)
    const settings = isRecord(profile.settings) ? profile.settings : undefined
    const selectedModelId =
      settings !== undefined &&
      typeof settings.modelId === 'string' &&
      models.some((model) => model.id === settings.modelId)
        ? settings.modelId
        : undefined
    const reasoningEffort =
      selectedModelId === undefined
        ? undefined
        : normalizeEffort(settings?.reasoningEffort, `${field}.settings.reasoningEffort`)
    return {
      id: createId(),
      name,
      apiKey: requireString(profile.apiKey, `${field}.apiKey`),
      active: profile.active,
      connectionRevision: 1,
      models,
      ...(profile.connection === undefined
        ? {}
        : { connection: parseConnection(profile.connection, `${field}.connection`) }),
      ...(selectedModelId === undefined ? {} : { selectedModelId }),
      ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
    }
  })
  for (const entry of pool) {
    if (!profiles.some((profile) => profile.name === entry.provider)) {
      throw invalid(`Agent settings modelPool entry "${entry.provider}" has no matching profile.`)
    }
  }
  return {
    version: 3,
    revision: 1,
    profiles,
    disabledTools: value.version === 2 ? parseDisabledTools(value.disabledTools) : [],
    ...(value.exaApiKey === undefined
      ? {}
      : { exaApiKey: requireString(value.exaApiKey, 'exaApiKey') }),
  }
}

/**
 * 把 v3 文档迁移为 v8：profiles 展平为全部同时可用的 providers，
 * 活动配置的已选模型合成为全局 selectedModel，旧 Exa Key 转为搜索凭据并固定 Exa 来源。
 *
 * @param value v3 文档对象
 * @param createId 为缺少标识的旧配置生成标识
 * @returns v8 结构的待校验文档
 */
function migrateV3Document(
  value: Record<string, unknown>,
  createId: () => string,
): Record<string, unknown> {
  let activeSeen = false
  let selectedModel: Record<string, unknown> | undefined
  const providers = requireArray(value.profiles, 'profiles').map((entry, index) => {
    const field = `profiles[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    if (typeof entry.active !== 'boolean') {
      throw invalid(`Agent settings field "${field}.active" must be a boolean.`)
    }
    const id = entry.id === undefined ? createId() : requireString(entry.id, `${field}.id`)
    const models = parseModels(entry.models, `${field}.models`)
    const selectedModelId = entry.selectedModelId
    if (selectedModelId !== undefined && typeof selectedModelId !== 'string') {
      throw invalid(`Agent settings field "${field}.selectedModelId" must be a string.`)
    }
    const reasoningEffort = normalizeEffort(entry.reasoningEffort, `${field}.reasoningEffort`)
    if (!activeSeen && entry.active) {
      activeSeen = true
      if (selectedModelId !== undefined && models.some((model) => model.id === selectedModelId)) {
        selectedModel = {
          providerId: id,
          modelId: selectedModelId,
          ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
        }
      }
    }
    return { ...entry, id, models, disabledModelIds: [] }
  })
  const exaApiKey =
    value.exaApiKey === undefined ? undefined : requireString(value.exaApiKey, 'exaApiKey')
  return {
    version: 8,
    revision: value.revision,
    providers,
    ...(selectedModel === undefined ? {} : { selectedModel }),
    disabledTools: value.disabledTools,
    webSearchSelection: { kind: 'provider', providerId: 'exa' },
    webSearchProviders: exaApiKey === undefined ? [] : [{ id: 'exa', apiKey: exaApiKey }],
  }
}

/**
 * 把 v7 文档转换为 v8 结构：保留连接与凭据，旧启用列表映射为模型集合，黑名单初始为空。
 *
 * @param value 旧版本文档对象
 * @returns v8 结构的待校验文档
 */
function migrateV7Document(value: Record<string, unknown>): Record<string, unknown> {
  const providers = requireArray(value.providers, 'providers').map((entry, index) => {
    const field = `providers[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const { enabledModels, ...provider } = entry
    return { ...provider, models: enabledModels, disabledModelIds: [] }
  })
  return { ...value, version: 8, providers }
}

/**
 * 把 v8 文档补齐标题总结模型选择；没有旧值时显式选择「跟随运行模型」。
 *
 * @param value v8 文档对象
 * @returns v9 结构的待校验文档
 */
function migrateV8Document(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, version: 9, titleModel: { kind: 'session' } }
}

/**
 * 把 v9 文档升级为 v10 结构；模型输入模态的旧语义由后续 v10 迁移按目录/覆盖处理。
 *
 * @param value v9 文档对象
 * @returns v10 结构的待校验文档
 */
function migrateV9Document(value: Record<string, unknown>): Record<string, unknown> {
  return { ...value, version: 10 }
}

/**
 * 把 v10 文档升级为 v11：补 Provider 停用标记，拆分输入模态来源，重命名选择字段为偏好。
 *
 * @param value v10 文档对象
 * @returns v11 结构的待校验文档
 */
function migrateV10Document(value: Record<string, unknown>): Record<string, unknown> {
  const providers = requireArray(value.providers, 'providers').map((entry, index) => {
    const field = `providers[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const models = requireArray(entry.models, `${field}.models`).map((model, modelIndex) => {
      const modelField = `${field}.models[${modelIndex}]`
      if (!isRecord(model)) throw invalid(`Agent settings field "${modelField}" must be an object.`)
      const { inputModalities, ...rest } = model
      if (inputModalities === undefined) return rest
      const declared = requireArray(inputModalities, `${modelField}.inputModalities`)
      // 旧文档无法区分目录声明与用户声明；只有包含图片的历史能力需要保留为覆盖偏好。
      return declared.includes('image') ? { ...rest, inputModalityOverride: declared } : rest
    })
    return { ...entry, disabled: false, models }
  })
  const selectedModel = value.selectedModel
  return {
    ...value,
    version: 11,
    providers,
    ...(selectedModel === undefined ? {} : { modelPreference: selectedModel }),
    titleModelPreference: value.titleModel,
  }
}

/**
 * 解析设置文档；支持当前版本与 v1/v2 → v3 → v8 → v9 → v10 → v11、v7 → v8 → v9 → v10 → v11 迁移链，其余版本或非法字段直接失败。
 *
 * @param value 持久化存储或外部输入的文档
 * @param createId 为旧文档缺少标识的配置生成标识
 * @returns 当前版本的完整设置文档
 */
export function parseAgentSettingsDocument(
  value: unknown,
  createId: () => string = defaultCreateProviderId,
): AgentSettingsDocument {
  if (!isRecord(value)) throw invalid('Agent settings document must be an object.')
  const current =
    value.version === AGENT_SETTINGS_VERSION
      ? value
      : value.version === 10
        ? migrateV10Document(value)
        : value.version === 9
          ? migrateV10Document(migrateV9Document(value))
          : value.version === 8
            ? migrateV10Document(migrateV9Document(migrateV8Document(value)))
            : value.version === 7
              ? migrateV10Document(
                  migrateV9Document(migrateV8Document(migrateV7Document(value))),
                )
              : value.version === 3
                ? migrateV10Document(
                    migrateV9Document(
                      migrateV8Document(migrateV3Document(value, createId)),
                    ),
                  )
                : value.version === 1 || value.version === 2
                  ? migrateV10Document(
                      migrateV9Document(
                        migrateV8Document(
                          migrateV3Document(migrateLegacyDocument(value, createId), createId),
                        ),
                      ),
                    )
                  : null
  if (current === null) {
    throw invalid('Agent settings document has an unsupported version.')
  }
  const providers = requireArray(current.providers, 'providers').map((entry, index) =>
    parseProvider(entry, index),
  )
  const providerIds = new Set<string>()
  for (const provider of providers) {
    if (providerIds.has(provider.id)) {
      throw invalid(`Agent settings field "providers" contains duplicate id "${provider.id}".`)
    }
    providerIds.add(provider.id)
  }
  const modelPreference = parseModelPreference(current.modelPreference)
  const titleModelPreference = parseTitleModelPreference(current.titleModelPreference)
  const webSearchProviders = parseWebSearchProviders(current.webSearchProviders)
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: requireCount(current.revision, 'revision'),
    providers,
    ...(modelPreference === undefined ? {} : { modelPreference }),
    titleModelPreference,
    disabledTools: parseDisabledTools(current.disabledTools),
    webSearchSelection: parseWebSearchSelection(current.webSearchSelection),
    webSearchProviders,
  }
}

/** 取指定提供商；不存在时明确报错，不做静默兜底。 */
export function requireProvider(
  document: AgentSettingsDocument,
  providerId: string,
): AgentProvider {
  const provider = document.providers.find((item) => item.id === providerId)
  if (!provider)
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
      'The Provider was not found.',
    )
  return provider
}

/**
 * 把单个 Provider 模型投影成 OpenAI-compatible 运行时设置。
 * @param provider 已保存的 Provider。
 * @param model 已验证属于该 Provider 的模型。
 * @param reasoningEffort 可选思考强度，只有支持该档位的调用方才会传入。
 * @returns 运行时设置；Provider 尚未保存连接时为 undefined。
 */
export function projectProviderModelSettings(
  provider: AgentProvider,
  model: ProviderModelView,
  reasoningEffort?: ProviderReasoningEffort,
): OpenAiCompatibleProviderSettings | undefined {
  if (!provider.connection) return undefined
  return {
    ...provider.connection,
    headers: { ...provider.connection.headers },
    modelId: model.id,
    modelName: model.name,
    maxOutputTokens: model.maxOutputTokens,
    reasoningEfforts: [...model.reasoningEfforts],
    inputModalities: [...resolveModelInputModalities(model)],
    ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
    ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
  }
}

/** 一次运行所需的模型设置与凭据；由同一份文档快照原子投影。 */
export interface ProjectedProviderRuntime {
  readonly apiKey: string
  readonly settings: OpenAiCompatibleProviderSettings
}

/**
 * 把指定 Provider 与模型投影成运行时所需的设置和凭据。
 * @param provider 来源 Provider。
 * @param model 该 Provider 的模型。
 * @param reasoningEffort 可选的思考强度。
 * @returns 连接与凭据齐全时返回投影；否则为 undefined。
 */
export function projectProviderModelRuntime(
  provider: AgentProvider,
  model: ProviderModelView,
  reasoningEffort?: ProviderReasoningEffort,
): ProjectedProviderRuntime | undefined {
  const settings = projectProviderModelSettings(provider, model, reasoningEffort)
  const apiKey = provider.apiKey.trim()
  if (!settings || !apiKey) return undefined
  return { apiKey, settings }
}

/**
 * 从一份设置文档投影有效已选模型的运行时设置与凭据。
 *
 * 可用性与思考强度由共享派生函数解析，不依赖命令维护的中间状态。
 * @param document 当前设置文档。
 * @returns 运行时投影；没有有效模型、连接或凭据时为 undefined。
 */
export function projectProviderRuntimeSettings(
  document: AgentSettingsDocument,
): ProjectedProviderRuntime | undefined {
  const selected = resolveModelPreference(document.providers, document.modelPreference)
  if (!selected) return undefined
  return projectProviderModelRuntime(
    selected.provider,
    selected.model,
    selected.selection.reasoningEffort,
  )
}

/** 复制标题总结模型选择，避免页面或运行时持有文档内部引用。 */
function cloneTitleModelSelection(selection: TitleModelSelection): TitleModelSelection {
  return selection.kind === 'fixed'
    ? { kind: 'fixed', providerId: selection.providerId, modelId: selection.modelId }
    : { kind: 'session' }
}

/** 把文档投影成页面消费的只读快照；选择字段为派生后的有效值。 */
export function projectProviderSnapshot(document: AgentSettingsDocument): ProviderSnapshot {
  return {
    revision: document.revision,
    providers: document.providers.map((item) => ({
      id: item.id,
      name: item.name,
      connection:
        item.connection === undefined
          ? null
          : { ...item.connection, headers: { ...item.connection.headers } },
      connectionRevision: item.connectionRevision,
      credentialPresent: Boolean(item.apiKey),
      disabled: item.disabled,
      models: structuredClone(item.models),
      disabledModelIds: [...item.disabledModelIds],
    })),
    selectedModel:
      resolveModelPreference(document.providers, document.modelPreference)?.selection ?? null,
    titleModel: resolveTitleModelPreference(document.providers, document.titleModelPreference),
  }
}

/** 把文档投影成网络搜索提供商列表与当前选择；密钥本身永不出宿主。 */
export function projectWebSearchProviderSnapshot(
  document: AgentSettingsDocument,
): WebSearchProviderSnapshot {
  return {
    providers: WEB_SEARCH_PROVIDERS.map((provider) => {
      const credential = document.webSearchProviders.find((entry) => entry.id === provider.id)
      return {
        id: provider.id,
        name: provider.name,
        apiKeyUrl: provider.apiKeyUrl,
        apiKeyRequired: provider.apiKeyRequired,
        apiKeyConfigured: Boolean(credential?.apiKey.trim()),
      }
    }),
    selection: cloneWebSearchSelection(document.webSearchSelection),
  }
}

/** 把文档投影成搜索运行时读取的配置快照。 */
export function projectWebSearchRuntimeSettings(
  document: AgentSettingsDocument,
): WebSearchRuntimeSettings {
  return {
    selection: cloneWebSearchSelection(document.webSearchSelection),
    credentials: document.webSearchProviders.map((entry) => ({ ...entry })),
  }
}

/**
 * 宿主设置文档的唯一内存与持久化入口。
 *
 * 写入只允许通过 `update`：变更函数拿到的是隔离副本，提交就是一次完整文档替换，
 * 不会出现半个更新；版本号与写入版本由这里统一维护，落盘成功后才替换内存状态。
 */
export class AgentSettingsStore implements AgentSettings {
  private document: AgentSettingsDocument | undefined

  constructor(private readonly storage: AgentSettingsStorage) {}

  /** 读取当前文档副本；首次访问时从存储载入，从未写入时使用空文档。 */
  async read(): Promise<AgentSettingsDocument> {
    return structuredClone(await this.currentDocument())
  }

  /**
   * 提交一次完整变更。
   *
   * @param change 在隔离副本上执行的变更函数；不得返回新文档
   * @returns 已提交的新文档
   */
  async update(change: (draft: AgentSettingsDocument) => void): Promise<AgentSettingsDocument> {
    const current = await this.currentDocument()
    const draft = structuredClone(current)
    change(draft)
    draft.version = AGENT_SETTINGS_VERSION
    draft.revision = current.revision + 1
    await this.storage.write(draft)
    this.document = draft
    return draft
  }

  /** 取内存文档；首次访问时从存储载入，避免调用方绕过 update 修改内部状态。 */
  private async currentDocument(): Promise<AgentSettingsDocument> {
    this.document ??= await this.load()
    return this.document
  }

  /** 载入存储内容；`null` 表示尚未写入，任何其它非法形状都明确报错。 */
  private async load(): Promise<AgentSettingsDocument> {
    const stored = await this.storage.read()
    return stored === null ? createEmptyAgentSettingsDocument() : parseAgentSettingsDocument(stored)
  }
}
