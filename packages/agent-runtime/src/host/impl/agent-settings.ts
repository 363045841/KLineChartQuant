/**
 * 宿主设置文档的唯一实现：当前版本文档校验、只读投影与原子写入。
 *
 * 文档只存在于宿主（SharedWorker）的内存与 IndexedDB/文件：提供商配置、模型、
 * 工具禁用集合、搜索来源与凭据都不经过页面。读到的永远是本模块产出的投影，而不是可变文档。
 */

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError } from '../../contracts/errors.js'
import {
  DEFAULT_PROVIDER_MAX_OUTPUT_TOKENS,
  PROVIDER_API_PROTOCOLS,
  PROVIDER_REASONING_EFFORTS,
  type ProviderApiProtocol,
  type ProviderModelSelection,
  type ProviderModelView,
  type ProviderReasoningEffort,
  type ProviderSnapshot,
} from '../../contracts/provider.js'
import {
  isWebSearchProviderUsable,
  type WebSearchProviderSnapshot,
  type WebSearchSelection,
} from '../../contracts/web-search.js'
import type { OpenAiCompatibleProviderSettings } from '../../provider-openai-compatible/types.js'
import { PROVIDER_SETTINGS_VERSION } from '../../provider-openai-compatible/types.js'
import {
  findWebSearchProvider,
  WEB_SEARCH_PROVIDERS,
} from '../../search/web-search-providers.js'
import type {
  WebSearchCredential,
  WebSearchRuntimeSettings,
} from '../../search/types.js'
import type {
  AgentProvider,
  AgentProviderConnection,
  AgentProviderModel,
  AgentSettings,
  AgentSettingsDocument,
  AgentSettingsStorage,
} from '../settings.js'

/** 当前设置文档版本；不兼容旧版本，结构变化时递增。 */
const AGENT_SETTINGS_VERSION = 8

/** 新装用户的空文档。 */
export function createEmptyAgentSettingsDocument(): AgentSettingsDocument {
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: 0,
    providers: [],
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
function normalizeEffort(
  value: unknown,
  field: string,
): ProviderReasoningEffort | undefined {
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
 * 校验模型记录；缺省输出上限使用具名默认值。
 *
 * @param value 页面、目录或文档提供的模型记录
 * @param field 错误定位前缀
 * @returns 可持久化的模型记录
 */
export function normalizeProviderModel(
  value: unknown,
  field = 'model',
): AgentProviderModel {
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
function parseModels(value: unknown, field: string): AgentProviderModel[] {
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

/** 解析停用黑名单；每个 id 必须指向已存在的模型且不重复。 */
function parseDisabledModelIds(
  value: unknown,
  models: readonly AgentProviderModel[],
  field: string,
): string[] {
  const ids = requireArray(value, field).map((entry, index) =>
    requireString(entry, `${field}[${index}]`),
  )
  const modelIds = new Set(models.map((model) => model.id))
  const seen = new Set<string>()
  for (const id of ids) {
    if (!modelIds.has(id)) {
      throw invalid(`Agent settings field "${field}" contains unknown model id "${id}".`)
    }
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
  const models = parseModels(value.models, `${field}.models`)
  return {
    id,
    name: normalizeProviderName(value.name),
    apiKey: requireString(value.apiKey, `${field}.apiKey`),
    connectionRevision: requireCount(value.connectionRevision, `${field}.connectionRevision`),
    models,
    disabledModelIds: parseDisabledModelIds(
      value.disabledModelIds,
      models,
      `${field}.disabledModelIds`,
    ),
    ...(value.connection === undefined
      ? {}
      : { connection: parseConnection(value.connection, `${field}.connection`) }),
  }
}

/** 解析全局选中模型，并校验它属于某个提供商的模型集合。 */
function parseSelectedModel(
  value: unknown,
  providers: readonly AgentProvider[],
): ProviderModelSelection | undefined {
  if (value === undefined) return undefined
  if (!isRecord(value)) throw invalid('Agent settings field "selectedModel" must be an object.')
  const providerId = requireString(value.providerId, 'selectedModel.providerId')
  const modelId = requireString(value.modelId, 'selectedModel.modelId')
  const provider = providers.find((entry) => entry.id === providerId)
  if (!provider)
    throw invalid('Agent settings field "selectedModel.providerId" does not match a Provider.')
  const model = provider.models.find((entry) => entry.id === modelId)
  if (!model)
    throw invalid('Agent settings field "selectedModel.modelId" is not in the Provider models.')
  if (provider.disabledModelIds.includes(modelId))
    throw invalid('Agent settings field "selectedModel.modelId" is disabled by the Provider.')
  const reasoningEffort = normalizeEffort(value.reasoningEffort, 'selectedModel.reasoningEffort')
  if (reasoningEffort !== undefined && !model.reasoningEfforts.includes(reasoningEffort))
    throw invalid(
      'Agent settings field "selectedModel.reasoningEffort" is not supported by the model.',
    )
  return {
    providerId,
    modelId,
    ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
  }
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

/** 解析网络搜索来源选择；引用未知提供商或必需 Key 缺失时显式失败。 */
function parseWebSearchSelection(
  value: unknown,
  credentials: readonly WebSearchCredential[],
): WebSearchSelection {
  if (!isRecord(value)) throw invalid('Agent settings field "webSearchSelection" must be an object.')
  if (value.kind === 'any') return { kind: 'any' }
  if (value.kind !== 'provider') {
    throw invalid('Agent settings field "webSearchSelection.kind" must be "any" or "provider".')
  }
  const providerId = requireString(value.providerId, 'webSearchSelection.providerId').trim()
  const descriptor = findWebSearchProvider(providerId)
  if (!descriptor) {
    throw invalid(
      'Agent settings field "webSearchSelection.providerId" does not match a web search provider.',
    )
  }
  const apiKeyConfigured = Boolean(
    credentials.find((entry) => entry.id === providerId)?.apiKey.trim(),
  )
  if (
    !isWebSearchProviderUsable({
      apiKeyRequired: descriptor.apiKeyRequired,
      apiKeyConfigured,
    })
  ) {
    throw invalid(
      `Agent settings field "webSearchSelection.providerId" requires a saved ${descriptor.name} API key.`,
    )
  }
  return { kind: 'provider', providerId }
}

/**
 * 把 v7 文档转换为当前版本结构：保留连接与凭据，旧启用列表映射为模型集合，黑名单初始为空。
 *
 * @param value 旧版本文档对象
 * @returns 当前版本结构的待校验文档
 */
function migrateV7Document(value: Record<string, unknown>): Record<string, unknown> {
  const providers = requireArray(value.providers, 'providers').map((entry, index) => {
    const field = `providers[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const { enabledModels, ...provider } = entry
    return { ...provider, models: enabledModels, disabledModelIds: [] }
  })
  return { ...value, version: AGENT_SETTINGS_VERSION, providers }
}

/**
 * 解析设置文档；仅支持当前版本与唯一一条 v7 升级迁移，其余版本或非法字段直接失败。
 *
 * @param value 持久化存储或外部输入的文档
 * @returns 当前版本的完整设置文档
 */
export function parseAgentSettingsDocument(value: unknown): AgentSettingsDocument {
  if (!isRecord(value)) throw invalid('Agent settings document must be an object.')
  const current =
    value.version === AGENT_SETTINGS_VERSION
      ? value
      : value.version === 7
        ? migrateV7Document(value)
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
      throw invalid(
        `Agent settings field "providers" contains duplicate id "${provider.id}".`,
      )
    }
    providerIds.add(provider.id)
  }
  const selectedModel = parseSelectedModel(current.selectedModel, providers)
  const webSearchProviders = parseWebSearchProviders(current.webSearchProviders)
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: requireCount(current.revision, 'revision'),
    providers,
    ...(selectedModel === undefined ? {} : { selectedModel }),
    disabledTools: parseDisabledTools(current.disabledTools),
    webSearchSelection: parseWebSearchSelection(current.webSearchSelection, webSearchProviders),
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

/** 取全局选中模型对应的提供商与模型；任一缺失返回 undefined。 */
function resolveSelectedModel(
  document: AgentSettingsDocument,
): { provider: AgentProvider; model: AgentProviderModel } | undefined {
  const selection = document.selectedModel
  if (!selection) return undefined
  const provider = document.providers.find((item) => item.id === selection.providerId)
  const model = provider?.models.find((item) => item.id === selection.modelId)
  return provider && model ? { provider, model } : undefined
}

/**
 * 把文档投影成运行时所需的已选模型设置。
 *
 * 选中模型必须仍属于某个提供商的模型集合，否则视为未配置——不变量由命令维护。
 */
export function projectProviderSettings(
  document: AgentSettingsDocument,
): OpenAiCompatibleProviderSettings | undefined {
  const selected = resolveSelectedModel(document)
  if (!selected) return undefined
  const { provider, model } = selected
  if (!provider.connection) return undefined
  const reasoningEffort = document.selectedModel?.reasoningEffort
  return {
    version: PROVIDER_SETTINGS_VERSION,
    ...provider.connection,
    modelId: model.id,
    modelName: model.name,
    maxOutputTokens: model.maxOutputTokens,
    reasoningEfforts: [...model.reasoningEfforts],
    ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
    ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
  }
}

/** 把文档投影成页面消费的只读快照。 */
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
      models: item.models.map(toModelView),
      disabledModelIds: [...item.disabledModelIds],
    })),
    selectedModel: document.selectedModel ? { ...document.selectedModel } : null,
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

/** 把持久化模型记录投影成视图；字段复制，避免页面拿到宿主引用。 */
function toModelView(model: AgentProviderModel): ProviderModelView {
  return {
    id: model.id,
    name: model.name,
    maxOutputTokens: model.maxOutputTokens,
    reasoningEfforts: [...model.reasoningEfforts],
    ...(model.contextWindow === undefined ? {} : { contextWindow: model.contextWindow }),
    ...(model.defaultReasoningEffort === undefined
      ? {}
      : { defaultReasoningEffort: model.defaultReasoningEffort }),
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

  /** 读取当前文档；首次访问时从存储载入，从未写入时使用空文档。 */
  async read(): Promise<AgentSettingsDocument> {
    this.document ??= await this.load()
    return this.document
  }

  /**
   * 提交一次完整变更。
   *
   * @param change 在隔离副本上执行的变更函数；不得返回新文档
   * @returns 已提交的新文档
   */
  async update(change: (draft: AgentSettingsDocument) => void): Promise<AgentSettingsDocument> {
    const current = await this.read()
    const draft = structuredClone(current)
    change(draft)
    draft.version = AGENT_SETTINGS_VERSION
    draft.revision = current.revision + 1
    await this.storage.write(draft)
    this.document = draft
    return draft
  }

  /** 载入存储内容；`null` 表示尚未写入，任何其它非法形状都明确报错。 */
  private async load(): Promise<AgentSettingsDocument> {
    const stored = await this.storage.read()
    return stored === null
      ? createEmptyAgentSettingsDocument()
      : parseAgentSettingsDocument(stored)
  }
}
