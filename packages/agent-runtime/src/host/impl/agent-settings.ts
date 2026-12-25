/**
 * 宿主独占的 Agent 设置文档、唯一写入口与对外投影。
 *
 * 文档只存在于宿主（SharedWorker）的内存与 IndexedDB：提供商配置、启用模型、
 * 工具禁用集合与 API Key 都不经过页面。外部只能通过 `AgentSettingsStore.update`
 * 提交一次完整变更，读到的永远是 projection，而不是可变文档。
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
import type { WebSearchProviderSnapshot } from '../../contracts/web-search.js'
import type { OpenAiCompatibleProviderSettings } from '../../provider-openai-compatible/types.js'
import { PROVIDER_SETTINGS_VERSION } from '../../provider-openai-compatible/types.js'
import {
  LEGACY_WEB_SEARCH_PROVIDER_ID,
  WEB_SEARCH_PROVIDERS,
} from '../../search/web-search-providers.js'
import type {
  AgentProvider,
  AgentProviderConnection,
  AgentProviderModel,
  AgentSettings,
  AgentSettingsDocument,
  AgentSettingsStorage,
  AgentWebSearchProvider,
} from '../settings.js'

/** 当前设置文档版本；结构变化必须递增并给出迁移。 */
const AGENT_SETTINGS_VERSION = 6

/** 新装用户的空文档。 */
export function createEmptyAgentSettingsDocument(): AgentSettingsDocument {
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: 0,
    providers: [],
    disabledTools: [],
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
 * 校验模型记录；缺省输出上限使用具名默认值。
 * @param value 页面或旧文档提供的模型记录。
 * @returns 可持久化的模型记录。
 */
export function normalizeProviderModel(value: unknown): AgentProviderModel {
  if (!isRecord(value)) throw invalid('The Provider model must be an object.')
  const id = requireString(value.id, 'model.id')
  if (!id) throw invalid('The Provider model id is required.')
  const reasoningEfforts = normalizeEfforts(value.reasoningEfforts ?? [], 'model.reasoningEfforts')
  const defaultReasoningEffort = normalizeEffort(
    value.defaultReasoningEffort,
    'model.defaultReasoningEffort',
  )
  if (defaultReasoningEffort !== undefined && !reasoningEfforts.includes(defaultReasoningEffort))
    throw invalid('The default reasoning effort must be one of the declared efforts.')
  return {
    id,
    name: requireString(value.name, 'model.name'),
    maxOutputTokens:
      value.maxOutputTokens === undefined
        ? DEFAULT_PROVIDER_MAX_OUTPUT_TOKENS
        : requirePositiveInteger(value.maxOutputTokens, 'model.maxOutputTokens'),
    reasoningEfforts,
    ...(value.contextWindow === undefined
      ? {}
      : { contextWindow: requirePositiveInteger(value.contextWindow, 'model.contextWindow') }),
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

/** 解析启用模型池记录。 */
function parseModels(value: unknown, field: string): AgentProviderModel[] {
  return requireArray(value, field).map((entry) => normalizeProviderModel(entry))
}

/** 解析当前版本提供商条目；`id` 缺失时生成标识。 */
function parseProvider(value: unknown, index: number, createId: () => string): AgentProvider {
  const field = `providers[${index}]`
  if (!isRecord(value)) throw invalid(`Agent settings field "${field}" must be an object.`)
  return {
    id: value.id === undefined ? createId() : requireString(value.id, `${field}.id`),
    name: normalizeProviderName(value.name),
    apiKey: requireString(value.apiKey, `${field}.apiKey`),
    connectionRevision: requireCount(value.connectionRevision, `${field}.connectionRevision`),
    enabledModels: parseModels(value.enabledModels, `${field}.enabledModels`),
    ...(value.connection === undefined
      ? {}
      : { connection: parseConnection(value.connection, `${field}.connection`) }),
  }
}

/** 解析全局选中模型，并校验它确实属于某个提供商的启用模型池。 */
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
  const model = provider.enabledModels.find((entry) => entry.id === modelId)
  if (!model)
    throw invalid('Agent settings field "selectedModel.modelId" is not enabled by the Provider.')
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

/** 解析当前版本的多提供商凭据列表；id 重复或字段类型错误直接失败。 */
function parseWebSearchProviders(value: unknown): AgentWebSearchProvider[] {
  const entries = requireArray(value, 'webSearchProviders').map((entry, index) => {
    const field = `webSearchProviders[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const id = requireString(entry.id, `${field}.id`).trim()
    if (!id) throw invalid(`Agent settings field "${field}.id" must be non-empty.`)
    return { id, apiKey: requireString(entry.apiKey, `${field}.apiKey`) }
  })
  const ids = new Set<string>()
  for (const entry of entries) {
    if (ids.has(entry.id))
      throw invalid(
        `Agent settings field "webSearchProviders" contains duplicate id "${entry.id}".`,
      )
    ids.add(entry.id)
  }
  return entries
}

/** 把旧版单提供商 API Key 迁移为当前多提供商列表；空值不保留条目。 */
function migrateLegacyWebSearchProviders(value: unknown, field: string): AgentWebSearchProvider[] {
  if (value === undefined) return []
  const apiKey = requireString(value, field)
  if (!apiKey.trim()) return []
  return [{ id: LEGACY_WEB_SEARCH_PROVIDER_ID, apiKey }]
}

/** 解析当前结构下的通用字段，版本迁移只负责转换字段名。 */
function parseCanonicalDocument(
  value: Record<string, unknown>,
  createId: () => string,
  webSearchProviders: AgentWebSearchProvider[],
): AgentSettingsDocument {
  const providers = requireArray(value.providers, 'providers').map((provider, index) =>
    parseProvider(provider, index, createId),
  )
  const selectedModel = parseSelectedModel(value.selectedModel, providers)
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: requireCount(value.revision, 'revision'),
    providers,
    ...(selectedModel === undefined ? {} : { selectedModel }),
    disabledTools: parseDisabledTools(value.disabledTools),
    webSearchProviders,
  }
}

/** 生成一个提供商标识。 */
function defaultCreateId(): string {
  return `pf_${crypto.randomUUID()}`
}

/**
 * 解析一份设置文档；形状不合法时明确报错，不尝试修复。
 *
 * v1 / v2 的模型池是跨配置的平铺列表，按 Provider 名称分派到各配置；
 * v3 的激活配置在迁移时提升为全局模型选择，找不到的旧选择直接丢弃。
 */
export function parseAgentSettingsDocument(
  value: unknown,
  createId: () => string = defaultCreateId,
): AgentSettingsDocument {
  if (!isRecord(value)) throw invalid('Agent settings document must be an object.')
  if (value.version === AGENT_SETTINGS_VERSION) {
    return parseCanonicalDocument(
      value,
      createId,
      parseWebSearchProviders(value.webSearchProviders),
    )
  }
  if (value.version === 5) {
    return parseCanonicalDocument(
      value,
      createId,
      migrateLegacyWebSearchProviders(value.webSearchApiKey, 'webSearchApiKey'),
    )
  }
  if (value.version === 4) {
    return parseCanonicalDocument(
      value,
      createId,
      migrateLegacyWebSearchProviders(value.exaApiKey, 'exaApiKey'),
    )
  }
  if (value.version === 3) return migrateV3Document(value, createId)
  if (value.version !== 1 && value.version !== 2)
    throw invalid('Agent settings document has an unsupported version.')
  return migrateLegacyDocument(value, createId)
}

/**
 * 把 v3 文档迁移到当前版本。
 *
 * 旧结构把模型池、选择和激活标记都挂在每个配置上；迁移后所有配置都变成
 * 可用的 Provider，仅原激活配置的有效选择被提升为全局选中模型。
 */
function migrateV3Document(
  value: Record<string, unknown>,
  createId: () => string,
): AgentSettingsDocument {
  let selectedModel: ProviderModelSelection | undefined
  const providers = requireArray(value.profiles, 'profiles').map((entry, index): AgentProvider => {
    const field = `profiles[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    if (typeof entry.active !== 'boolean')
      throw invalid(`Agent settings field "${field}.active" must be a boolean.`)
    const id = entry.id === undefined ? createId() : requireString(entry.id, `${field}.id`)
    const enabledModels = parseModels(entry.models, `${field}.models`)
    const legacySelectedId =
      typeof entry.selectedModelId === 'string'
        ? entry.selectedModelId
        : entry.selectedModelId === undefined
          ? undefined
          : requireString(entry.selectedModelId, `${field}.selectedModelId`)
    if (entry.active && legacySelectedId !== undefined) {
      const selected = enabledModels.find((model) => model.id === legacySelectedId)
      if (selected) {
        const reasoningEffort = normalizeEffort(entry.reasoningEffort, `${field}.reasoningEffort`)
        selectedModel = {
          providerId: id,
          modelId: legacySelectedId,
          ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
        }
      }
    }
    return {
      id,
      name: normalizeProviderName(entry.name),
      apiKey: requireString(entry.apiKey, `${field}.apiKey`),
      connectionRevision: requireCount(entry.connectionRevision, `${field}.connectionRevision`),
      enabledModels,
      ...(entry.connection === undefined
        ? {}
        : { connection: parseConnection(entry.connection, `${field}.connection`) }),
    }
  })
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: requireCount(value.revision, 'revision'),
    providers,
    ...(selectedModel === undefined ? {} : { selectedModel }),
    disabledTools: parseDisabledTools(value.disabledTools),
    webSearchProviders: migrateLegacyWebSearchProviders(value.exaApiKey, 'exaApiKey'),
  }
}

/**
 * 把 v1 / v2 文档迁移到当前版本。
 *
 * 旧文档的 `profile.settings` 是选中模型的整份副本：这里只保留模型身份，
 * 能力字段从同配置的模型池记录重建，其余副本丢弃。
 */
function migrateLegacyDocument(
  value: Record<string, unknown>,
  createId: () => string,
): AgentSettingsDocument {
  const pool = requireArray(value.modelPool, 'modelPool').map((entry, index) => {
    if (!isRecord(entry))
      throw invalid(`Agent settings field "modelPool[${index}]" must be an object.`)
    return {
      provider: requireString(entry.provider, `modelPool[${index}].provider`),
      model: normalizeProviderModel(entry),
    }
  })
  let selectedModel: ProviderModelSelection | undefined
  const providers = requireArray(value.profiles, 'profiles').map((entry, index): AgentProvider => {
    const field = `profiles[${index}]`
    if (!isRecord(entry)) throw invalid(`Agent settings field "${field}" must be an object.`)
    const name = normalizeProviderName(entry.name)
    if (typeof entry.active !== 'boolean')
      throw invalid(`Agent settings field "${field}.active" must be a boolean.`)
    const id = createId()
    const enabledModels = pool.filter((item) => item.provider === name).map((item) => item.model)
    const settings = isRecord(entry.settings) ? entry.settings : undefined
    const configuredModelId =
      settings !== undefined && typeof settings.modelId === 'string' ? settings.modelId : undefined
    const selected =
      configuredModelId === undefined
        ? undefined
        : enabledModels.find((model) => model.id === configuredModelId)
    if (entry.active && selected) {
      const reasoningEffort = normalizeEffort(
        settings?.reasoningEffort,
        `${field}.settings.reasoningEffort`,
      )
      selectedModel = {
        providerId: id,
        modelId: selected.id,
        ...(reasoningEffort === undefined ? {} : { reasoningEffort }),
      }
    }
    return {
      id,
      name,
      apiKey: requireString(entry.apiKey, `${field}.apiKey`),
      connectionRevision: 1,
      enabledModels,
      ...(entry.connection === undefined
        ? {}
        : { connection: parseConnection(entry.connection, `${field}.connection`) }),
    }
  })
  for (const entry of pool) {
    if (!providers.some((provider) => provider.name === entry.provider))
      throw invalid(`Agent settings modelPool entry "${entry.provider}" has no matching Provider.`)
  }
  return {
    version: AGENT_SETTINGS_VERSION,
    revision: 1,
    providers,
    ...(selectedModel === undefined ? {} : { selectedModel }),
    disabledTools: value.version === 2 ? parseDisabledTools(value.disabledTools) : [],
    webSearchProviders: migrateLegacyWebSearchProviders(value.exaApiKey, 'exaApiKey'),
  }
}

/**
 * 把旧版 LocalStorage 文档转换成宿主文档。
 *
 * 旧文档没有版本字段，凭据存在配置上；导入是唯一的兼容入口，导入后页面删除旧键。
 */
function parseLegacySettingsDocument(
  value: unknown,
  createId: () => string = defaultCreateId,
): AgentSettingsDocument {
  if (!isRecord(value)) throw invalid('Legacy Agent settings must be an object.')
  return migrateLegacyDocument({ ...value, version: 2 }, createId)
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

/** 取全局选中模型对应的提供商与启用模型；任一缺失返回 undefined。 */
function resolveSelectedModel(document: AgentSettingsDocument):
  | {
      provider: AgentProvider
      model: AgentProviderModel
    }
  | undefined {
  const selection = document.selectedModel
  if (!selection) return undefined
  const provider = document.providers.find((item) => item.id === selection.providerId)
  const model = provider?.enabledModels.find((item) => item.id === selection.modelId)
  return provider && model ? { provider, model } : undefined
}

/**
 * 把文档投影成运行时所需的已选模型设置。
 *
 * 选中模型必须仍属于某个提供商的启用模型池，否则视为未配置——不变量由命令维护。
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
      enabledModels: item.enabledModels.map(toModelView),
    })),
    selectedModel: document.selectedModel ? { ...document.selectedModel } : null,
  }
}

/** 把文档投影成网络搜索提供商列表；密钥本身永不出宿主。 */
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
        apiKeyConfigured: Boolean(credential?.apiKey.trim()),
      }
    }),
  }
}

/** 把持久化模型记录投影成视图；数组复制，避免页面拿到宿主引用。 */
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
 * 不会出现半个更新；版本号与写入版本由这里统一维护。
 */
export class AgentSettingsStore implements AgentSettings {
  private document: AgentSettingsDocument | undefined

  constructor(
    private readonly storage: AgentSettingsStorage,
    private readonly createId: () => string = defaultCreateId,
  ) {}

  /** 读取当前文档；首次访问时从存储载入，从未写入时使用空文档。 */
  async read(): Promise<AgentSettingsDocument> {
    this.document ??= await this.load()
    return this.document
  }

  /**
   * 提交一次完整变更。
   * @param change 在隔离副本上执行的变更函数；不得返回新文档。
   * @returns 已提交的新文档。
   */
  async update(change: (draft: AgentSettingsDocument) => void): Promise<AgentSettingsDocument> {
    const current = await this.read()
    const draft = structuredClone(current)
    change(draft)
    draft.version = AGENT_SETTINGS_VERSION
    draft.revision = current.revision + 1
    this.document = draft
    await this.storage.write(draft)
    return draft
  }

  /** 用旧版文档替换全部设置；已有文档时拒绝，保证迁移只发生一次。 */
  async importLegacy(raw: unknown): Promise<void> {
    if ((await this.storage.read()) !== null)
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.DUPLICATE_REQUEST,
        'Agent settings were already imported into the host store.',
      )
    await this.commit(parseLegacySettingsDocument(raw, this.createId))
  }

  /** 直接落盘一份已解析文档；只供迁移与内部初始化使用。 */
  private async commit(document: AgentSettingsDocument): Promise<void> {
    this.document = document
    await this.storage.write(document)
  }

  /** 载入存储内容；`null` 表示尚未写入，任何其它非法形状都明确报错。 */
  private async load(): Promise<AgentSettingsDocument> {
    const stored = await this.storage.read()
    return stored === null
      ? createEmptyAgentSettingsDocument()
      : parseAgentSettingsDocument(stored, this.createId)
  }
}
