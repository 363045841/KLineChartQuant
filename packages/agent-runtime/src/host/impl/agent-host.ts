/**
 * Agent 宿主：一个 origin 唯一的会话、Provider 与运行编排所有者。
 *
 * 宿主运行在 Worker 中（浏览器多标签用 SharedWorker，单页面宿主用 DedicatedWorker），只通过协议与页面交互：
 * - 会话、模型、Provider 配置直接落在宿主的 IndexedDB；
 * - 图表工具与用户提问经 `tools.execute` / `questions.ask` 路由回发起页；
 * - 事件统一广播给已接入页面，页面只做展示与转发。
 */

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import type { ModelInputModality } from '@earendil-works/pi-ai'
import type { EntryId } from '@earendil-works/pi-durable'
import { AgentApplicationService } from '../../application/agent-application-service.js'
import type { RunPlanInput } from '../../application/types.js'
import {
  AgentRuntimeError,
  agentRuntimeErrorFromView,
  toAgentRuntimeError,
} from '../../contracts/errors.js'
import type {
  ProviderConnectionDraftInput,
  ProviderConnectionInput,
  ProviderReasoningEffort,
  ProviderSnapshot,
  TitleModelSelection,
} from '../../contracts/provider.js'
import type {
  AgentSessionView,
  AgentToolView,
  AgentTranscriptView,
  AgentWorkspaceEvent,
  BranchMessageInput,
  ContinueRunInput,
  EditMessageInput,
  StartRunInput,
} from '../../contracts/ui.js'
import { AGENT_UI_PROTOCOL_VERSION } from '../../contracts/ui.js'
import {
  isWebSearchProviderUsable,
  type WebSearchProviderSnapshot,
  type WebSearchSelection,
} from '../../contracts/web-search.js'
import type { AgentRunPlan, RuntimeToolDefinition, RuntimeToolResult } from '../../pi/types.js'
import { normalizeProviderBaseUrl } from '../../provider-openai-compatible/http.js'
import type { OpenAiCompatibleRuntimeSupport } from '../../provider-openai-compatible/runtime.js'
import { createOpenAiCompatibleRuntimeSupport } from '../../provider-openai-compatible/runtime.js'
import { WebSearchService } from '../../search/impl/web-search-service.js'
import { createWebSearchTool, WEB_SEARCH_TOOL_METADATA } from '../../search/impl/web-search-tool.js'
import { findWebSearchProvider } from '../../search/web-search-providers.js'
import { createTitleGenerator } from '../../titles/impl/create-title-generator.js'
import {
  ASK_USER_TOOL_METADATA,
  type AskUserExecutionContext,
  type AskUserOutcome,
  type AskUserRequest,
  createAskUserTool,
} from '../../tools/ask-user-tool.js'
import { withToolFailureBoundary } from '../../tools/failure.js'
import {
  AGENT_HOST_PROTOCOL_VERSION,
  type AgentClientMessage,
  type AgentClientMethodName,
  type AgentClientParams,
  type AgentClientRequest,
  type AgentClientResult,
  type AgentHostMethodName,
  type AgentHostParams,
  type AgentHostRequest,
  type AgentHostResult,
  type AgentHostToolState,
  type ChartToolDescriptor,
} from '../protocol.js'
import type { AgentSettings, AgentSettingsDocument } from '../settings.js'
import type { AgentClientSender, AgentHostOptions, AgentRuntimeSessions } from '../types.js'
import {
  normalizeModelInputModalities,
  normalizeProviderHeaders,
  normalizeProviderModel,
  normalizeProviderName,
  normalizeProviderProtocol,
  normalizeTitleModelSelection,
  projectProviderSettings,
  projectProviderSnapshot,
  projectWebSearchProviderSnapshot,
  projectWebSearchRuntimeSettings,
  requireProvider,
  selectedModelProvider,
} from './agent-settings.js'
import { withModeGate } from './mode-gate.js'

/** 某次运行所用的页面能力来源：发起页与它声明的图表工具。 */
interface RunToolSource {
  readonly clientId: string
  readonly tools: readonly ChartToolDescriptor[]
}

/** 等待页面应答的调用。 */
interface PendingClientCall {
  readonly resolve: (result: unknown) => void
  readonly reject: (error: unknown) => void
  /** 中止时同时撤销页面上的待办。 */
  readonly detach: () => void
}

/** 宿主实现；所有页面能力只经协议调用，页面不直接触达内部状态。 */
export class AgentHost {
  private readonly settings: AgentSettings
  private readonly createSessions: () => Promise<AgentRuntimeSessions>
  private readonly imageProcessor: AgentHostOptions['imageProcessor']
  private readonly fetchImplementation: typeof globalThis.fetch
  private readonly createId: () => string
  private readonly clients = new Map<string, AgentClientSender>()
  private readonly pendingCalls = new Map<string, PendingClientCall>()
  private readonly runSources = new Map<string, RunToolSource>()
  /** 租约 → 会话；租约 → 持有它的页面；会话 → 全部租约。 */
  private readonly leaseSessions = new Map<string, string>()
  private readonly leaseClients = new Map<string, string>()
  private readonly sessionLeases = new Map<string, Set<string>>()
  private readonly credentials: {
    read(signal?: AbortSignal): Promise<string | undefined>
  }
  private readonly support: OpenAiCompatibleRuntimeSupport
  private readonly webSearch: WebSearchService
  private readonly handlers: {
    [K in AgentHostMethodName]: (
      clientId: string,
      params: AgentHostParams<K>,
    ) => Promise<AgentHostResult<K>>
  }
  private runtimePromise: Promise<AgentApplicationService> | undefined
  private durable: AgentRuntimeSessions | undefined

  constructor(options: AgentHostOptions) {
    this.settings = options.settings
    this.createSessions = options.createSessions
    this.imageProcessor = options.imageProcessor
    this.fetchImplementation = options.fetch ?? globalThis.fetch.bind(globalThis)
    this.createId = options.createId ?? (() => crypto.randomUUID())
    // 凭据只读；写入与清除都经连接命令落在同一份设置文档上。
    this.credentials = {
      read: async () => {
        const apiKey = selectedModelProvider(await this.settings.read())?.apiKey
        return apiKey || undefined
      },
    }
    this.support = createOpenAiCompatibleRuntimeSupport({
      credentials: this.credentials,
      settings: { read: async () => projectProviderSettings(await this.settings.read()) },
      fetch: this.fetchImplementation,
      runtime: options.providerRuntime,
      ...(options.diagnostics === undefined ? {} : { diagnostics: options.diagnostics }),
      tools: (input) => this.resolveTools(input),
    })
    this.webSearch = new WebSearchService({
      fetch: this.fetchImplementation,
      readSettings: async () => projectWebSearchRuntimeSettings(await this.settings.read()),
    })
    this.handlers = this.createHandlers()
  }

  /** 接入一个页面；同一 clientId 重连时替换出口。 */
  attachClient(clientId: string, send: AgentClientSender): void {
    this.clients.set(clientId, send)
  }

  /**
   * 断开一个页面。
   *
   * 该页面发起但尚未应答的调用全部失败，它持有的会话租约一并释放。
   */
  async detachClient(clientId: string): Promise<void> {
    this.clients.delete(clientId)
    for (const [id, pending] of this.pendingCalls) {
      this.pendingCalls.delete(id)
      pending.detach()
      pending.reject(
        new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
          'The Agent client disconnected before replying.',
          {
            retryable: false,
          },
        ),
      )
    }
    for (const [leaseId, owner] of [...this.leaseClients]) {
      if (owner === clientId) await this.dropLease(leaseId)
    }
    for (const [sessionId, source] of this.runSources) {
      if (source.clientId === clientId) this.runSources.delete(sessionId)
    }
  }

  /** 接收页面消息；应答、断开与请求分开处理。 */
  receive(clientId: string, message: AgentClientMessage): void {
    if (message.kind === 'detach') {
      void this.detachClient(clientId)
      return
    }
    if (message.kind === 'response') {
      const pending = this.pendingCalls.get(message.id)
      if (!pending) return
      this.pendingCalls.delete(message.id)
      pending.detach()
      if (message.ok) pending.resolve(message.result)
      else pending.reject(agentRuntimeErrorFromView(message.error))
      return
    }
    void this.dispatch(clientId, message)
  }

  /** 关闭宿主：结束运行、释放存储，不再接受新调用。 */
  async close(): Promise<void> {
    this.clients.clear()
    for (const [id, pending] of this.pendingCalls) {
      this.pendingCalls.delete(id)
      pending.detach()
      pending.reject(
        new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.ABORTED, 'The Agent host is closing.'),
      )
    }
    const pending = this.runtimePromise
    this.runtimePromise = undefined
    if (pending) {
      const runtime = await pending.catch(() => undefined)
      await runtime?.close()
    }
    await this.durable?.close()
    this.durable = undefined
  }

  /** 分发一次页面请求；错误以应答形式回传，不中断宿主。 */
  private async dispatch(clientId: string, request: AgentHostRequest): Promise<void> {
    if (request.protocolVersion !== AGENT_HOST_PROTOCOL_VERSION) {
      this.respond(
        clientId,
        request.id,
        false,
        new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PROTOCOL,
          `Agent host protocol ${request.protocolVersion} is not supported.`,
        ),
      )
      return
    }
    try {
      // 序列化边界：泛型方法名无法让编译器把 params 收窄到对应成员，
      // 处理表与协议方法一一对应，签名由协议类型约束。
      const handler = this.handlers[request.method] as unknown as (
        clientId: string,
        params: unknown,
      ) => Promise<unknown>
      const result = await handler(clientId, request.params)
      this.respond(clientId, request.id, true, result)
    } catch (error) {
      this.respond(clientId, request.id, false, toAgentRuntimeError(error))
    }
  }

  /** 单条应答；目标页面已断开时没有接收方，直接丢弃。 */
  private respond(clientId: string, id: string, ok: boolean, payload: unknown): void {
    const send = this.clients.get(clientId)
    if (!send) return
    if (ok) send({ kind: 'response', id, ok: true, result: payload })
    else
      send({
        kind: 'response',
        id,
        ok: false,
        error: toAgentRuntimeError(payload).toView(),
      })
  }

  /** 方法表：键与协议方法一一对应，签名由协议类型约束。 */
  private createHandlers(): {
    [K in AgentHostMethodName]: (
      clientId: string,
      params: AgentHostParams<K>,
    ) => Promise<AgentHostResult<K>>
  } {
    return {
      'sessions.list': async () => this.listSessions(),
      'sessions.open': async (clientId, params) => this.openSession(clientId, params.sessionId),
      'sessions.release': async (clientId, params) => {
        await this.releaseLease(clientId, params.leaseId)
        return undefined
      },
      'sessions.loadEarlier': async (_clientId, params) => this.loadEarlier(params.sessionId),
      'sessions.fillGap': async (_clientId, params) =>
        this.fillGap(params.sessionId, params.after, params.upTo),
      'sessions.create': async () => this.createSession(),
      'sessions.rename': async (_clientId, params) => {
        await this.renameSession(params.sessionId, params.title)
        return undefined
      },
      'sessions.delete': async (_clientId, params) => {
        await this.deleteSession(params.sessionId)
        return undefined
      },

      'runs.start': async (clientId, params) => this.startRun(clientId, params.input, params.tools),
      'runs.cancel': async (_clientId, params) => {
        await this.cancelRun(params.sessionId)
        return undefined
      },
      'runs.retry': async (clientId, params) => this.retryRun(clientId, params.input, params.tools),
      'runs.continue': async (clientId, params) =>
        this.continueRun(clientId, params.input, params.tools),
      'runs.edit': async (clientId, params) =>
        this.editMessage(clientId, params.input, params.tools),

      'provider.snapshot': async () => this.providerSnapshot(),
      'provider.create': async (_clientId, params) =>
        this.createProvider(params.name, params.connection),
      'provider.delete': async (_clientId, params) => this.deleteProvider(params.providerId),
      'provider.connection.save': async (_clientId, params) => this.saveProvider(params),
      'provider.models.refresh': async (_clientId, params) =>
        this.refreshProviderModels(params.providerId),
      'provider.model.setEnabled': async (_clientId, params) =>
        this.setProviderModelEnabled(params.providerId, params.modelId, params.enabled),
      'provider.model.setInputModalities': async (_clientId, params) =>
        this.setProviderModelInputModalities(
          params.providerId,
          params.modelId,
          params.inputModalities,
        ),
      'provider.model.select': async (_clientId, params) =>
        this.selectProviderModel(params.providerId, params.modelId),
      'provider.reasoningEffort': async (_clientId, params) =>
        this.setProviderReasoningEffort(params.effort),
      'provider.titleModel.select': async (_clientId, params) =>
        this.selectTitleModel(params.selection),
      'webSearchProvider.snapshot': async () => this.webSearchProviderSnapshot(),
      'webSearchProvider.apiKey': async (_clientId, params) =>
        this.saveWebSearchProviderApiKey(params.providerId, params.apiKey),
      'webSearchProvider.select': async (_clientId, params) =>
        this.selectWebSearchProvider(params.selection),

      'tools.list': async () => this.listHostTools(),
      'tools.setEnabled': async (_clientId, params) => {
        await this.setToolEnabled(params.name, params.enabled)
        return undefined
      },
    }
  }

  /** 会话目录。 */
  private async listSessions(): Promise<AgentSessionView[]> {
    return (await this.runtime()).listSessions()
  }

  /** 打开会话并签发一份观察租约。 */
  private async openSession(
    clientId: string,
    sessionId: string,
  ): Promise<{ transcript: AgentTranscriptView; leaseId: string }> {
    const transcript = await (await this.runtime()).openSession(sessionId)
    const leaseId = this.createId()
    this.leaseSessions.set(leaseId, sessionId)
    this.leaseClients.set(leaseId, clientId)
    const leases = this.sessionLeases.get(sessionId) ?? new Set<string>()
    leases.add(leaseId)
    this.sessionLeases.set(sessionId, leases)
    return { transcript, leaseId }
  }

  /** 释放一份租约；只允许持有它的页面释放。 */
  private async releaseLease(clientId: string, leaseId: string): Promise<void> {
    if (this.leaseClients.get(leaseId) !== clientId)
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
        'The Agent session lease is not held by this client.',
      )
    await this.dropLease(leaseId)
  }

  /**
   * 丢弃一份租约记账。
   *
   * 同一会话的最后一个租约离开时才关闭订阅，否则其它观察者会失去实时更新。
   */
  private async dropLease(leaseId: string): Promise<void> {
    const sessionId = this.leaseSessions.get(leaseId)
    if (sessionId === undefined) return
    this.leaseSessions.delete(leaseId)
    this.leaseClients.delete(leaseId)
    const leases = this.sessionLeases.get(sessionId)
    leases?.delete(leaseId)
    if (leases && leases.size > 0) return
    this.sessionLeases.delete(sessionId)
    await (await this.runtime()).closeSession(sessionId)
  }

  /** 加载更早一页。 */
  private async loadEarlier(sessionId: string): Promise<AgentTranscriptView> {
    return (await this.runtime()).loadEarlier(sessionId)
  }

  /** 补齐条目流缺口。 */
  private async fillGap(
    sessionId: string,
    after: EntryId,
    upTo: EntryId,
  ): Promise<AgentTranscriptView> {
    return (await this.runtime()).fillGap(sessionId, after, upTo)
  }

  /** 新建会话。 */
  private async createSession(): Promise<AgentSessionView> {
    return (await this.runtime()).createSession()
  }

  /** 重命名会话。 */
  private async renameSession(sessionId: string, title: string): Promise<void> {
    await (await this.runtime()).renameSession(sessionId, title)
  }

  /** 删除会话；宿主随删除一并丢弃该会话的全部租约。 */
  private async deleteSession(sessionId: string): Promise<void> {
    await (await this.runtime()).deleteSession(sessionId)
    this.webSearch.forgetSession(sessionId)
    const leases = this.sessionLeases.get(sessionId)
    if (!leases) return
    for (const leaseId of [...leases]) {
      this.leaseSessions.delete(leaseId)
      this.leaseClients.delete(leaseId)
    }
    this.sessionLeases.delete(sessionId)
  }

  /** 发起运行；工具描述随运行登记，供计划构建时解析。 */
  private async startRun(
    clientId: string,
    input: StartRunInput,
    tools: readonly ChartToolDescriptor[],
  ): Promise<{ runId: string; sessionId: string }> {
    this.registerRunSource(input.sessionId, clientId, tools)
    return (await this.runtime()).startRun(input)
  }

  /** 中止运行。 */
  private async cancelRun(sessionId: string): Promise<void> {
    await (await this.runtime()).cancelRun(sessionId)
  }

  /** 重新生成。 */
  private async retryRun(
    clientId: string,
    input: BranchMessageInput,
    tools: readonly ChartToolDescriptor[],
  ): Promise<{ runId: string; sessionId: string }> {
    this.registerRunSource(input.sessionId, clientId, tools)
    return (await this.runtime()).retryRun(input)
  }

  /** 继续运行。 */
  private async continueRun(
    clientId: string,
    input: ContinueRunInput,
    tools: readonly ChartToolDescriptor[],
  ): Promise<{ runId: string; sessionId: string }> {
    this.registerRunSource(input.sessionId, clientId, tools)
    return (await this.runtime()).continueRun(input)
  }

  /** 编辑重发。 */
  private async editMessage(
    clientId: string,
    input: EditMessageInput,
    tools: readonly ChartToolDescriptor[],
  ): Promise<{ runId: string; sessionId: string }> {
    this.registerRunSource(input.sessionId, clientId, tools)
    return (await this.runtime()).editMessage(input)
  }

  /** 登记某会话当前由哪个页面发起、声明了哪些图表工具。 */
  private registerRunSource(
    sessionId: string,
    clientId: string,
    tools: readonly ChartToolDescriptor[],
  ): void {
    if (!this.clients.has(clientId))
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
        'The Agent client is not attached to the host.',
      )
    this.runSources.set(sessionId, { clientId, tools })
  }

  /** 当前 Provider 快照；页面渲染的唯一读入口。 */
  private async providerSnapshot(): Promise<ProviderSnapshot> {
    return projectProviderSnapshot(await this.settings.read())
  }

  /** 提交一次 Provider 文档变更并返回新快照。 */
  private async updateProvider(
    change: (document: AgentSettingsDocument) => void,
  ): Promise<ProviderSnapshot> {
    return projectProviderSnapshot(await this.settings.update(change))
  }

  /** 原子新建提供商并保存其连接；模型集合在首次目录刷新后填满。 */
  private async createProvider(
    name: string,
    connection: ProviderConnectionDraftInput,
  ): Promise<ProviderSnapshot> {
    const providerName = normalizeProviderName(name)
    const baseUrl = normalizeProviderBaseUrl(connection.baseUrl)
    const headers = normalizeProviderHeaders(connection.headers)
    const protocol = normalizeProviderProtocol(connection.protocol)
    const apiKey = connection.apiKey?.trim()
    return this.updateProvider((document) => {
      requireUniqueProviderName(document, providerName)
      document.providers.push({
        id: `pf_${this.createId()}`,
        name: providerName,
        apiKey: apiKey ?? '',
        connectionRevision: 1,
        connection: { baseUrl, headers, protocol },
        models: [],
        disabledModelIds: [],
      })
    })
  }

  /** 删除提供商及其凭据与模型；选中其模型时同步清空全局选择，标题总结模型引用时拒绝删除。 */
  private async deleteProvider(providerId: string): Promise<ProviderSnapshot> {
    return this.updateProvider((document) => {
      requireProvider(document, providerId)
      if (document.titleModel.kind === 'fixed' && document.titleModel.providerId === providerId) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
          'Change the title summarization model before deleting this Provider.',
        )
      }
      document.providers = document.providers.filter((provider) => provider.id !== providerId)
      if (document.selectedModel?.providerId === providerId) delete document.selectedModel
    })
  }

  /** 同时保存提供商名称与连接；连接或有效凭据变化时递增连接版本，模型保持不动。 */
  private async saveProvider(input: ProviderConnectionInput): Promise<ProviderSnapshot> {
    const name = normalizeProviderName(input.name)
    const baseUrl = normalizeProviderBaseUrl(input.baseUrl)
    const headers = normalizeProviderHeaders(input.headers)
    const protocol = normalizeProviderProtocol(input.protocol)
    const trimmedKey = input.apiKey?.trim()
    const nextApiKey = trimmedKey === undefined || trimmedKey.length === 0 ? undefined : trimmedKey
    return this.updateProvider((document) => {
      const provider = requireProvider(document, input.providerId)
      if (name !== provider.name) requireUniqueProviderName(document, name, provider.id)
      provider.name = name
      const changed =
        provider.connection === undefined ||
        provider.connection.baseUrl !== baseUrl ||
        provider.connection.protocol !== protocol ||
        !sameProviderHeaders(provider.connection.headers, headers)
      const credentialChanged = nextApiKey !== undefined && nextApiKey !== provider.apiKey
      provider.connection = { baseUrl, headers, protocol }
      if (changed || credentialChanged) provider.connectionRevision += 1
      if (nextApiKey !== undefined) provider.apiKey = nextApiKey
    })
  }

  /** 读取远端模型目录并用返回集合替换 Provider 模型集合，返回最新快照。 */
  private async refreshProviderModels(providerId: string): Promise<ProviderSnapshot> {
    const snapshot = await this.settings.read()
    const provider = requireProvider(snapshot, providerId)
    if (!provider.connection) {
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        'Save the Provider connection before refreshing models.',
      )
    }
    const models = await this.support.catalog.listModels({
      baseUrl: provider.connection.baseUrl,
      ...(provider.apiKey ? { apiKey: provider.apiKey } : {}),
    })
    const entries = models.map((model, index) => {
      const existing = provider.models.find((entry) => entry.id === model.id)
      return normalizeProviderModel(
        {
          ...model,
          // 目录未声明输入模态时保留用户已声明的能力；目录声明优先于旧值。
          ...(model.inputModalities === undefined && existing !== undefined
            ? { inputModalities: existing.inputModalities }
            : {}),
        },
        `availableModels[${index}]`,
      )
    })
    const document = await this.settings.update((draft) => {
      const current = requireProvider(draft, providerId)
      if (!current.connection || current.connectionRevision !== provider.connectionRevision) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.TARGET_MISMATCH,
          'The Provider connection changed while refreshing models.',
        )
      }
      const titleModel = draft.titleModel
      if (
        titleModel.kind === 'fixed' &&
        titleModel.providerId === providerId &&
        !entries.some((entry) => entry.id === titleModel.modelId)
      ) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
          'Change the title summarization model before refreshing models that remove it.',
        )
      }
      current.models = entries
      const modelIds = new Set(entries.map((entry) => entry.id))
      current.disabledModelIds = current.disabledModelIds.filter((id) => modelIds.has(id))
      const selection = draft.selectedModel
      if (selection?.providerId === providerId) {
        const selectedEntry = entries.find((entry) => entry.id === selection.modelId)
        if (!selectedEntry) {
          delete draft.selectedModel
        } else if (
          selection.reasoningEffort !== undefined &&
          !selectedEntry.reasoningEfforts.includes(selection.reasoningEffort)
        ) {
          draft.selectedModel =
            selectedEntry.defaultReasoningEffort === undefined
              ? { providerId, modelId: selectedEntry.id }
              : {
                  providerId,
                  modelId: selectedEntry.id,
                  reasoningEffort: selectedEntry.defaultReasoningEffort,
                }
        }
      }
    })
    return projectProviderSnapshot(document)
  }

  /** 更新模型停用黑名单；停用当前选中模型时同步清空选择，标题总结模型引用时拒绝停用。 */
  private async setProviderModelEnabled(
    providerId: string,
    modelId: string,
    enabled: boolean,
  ): Promise<ProviderSnapshot> {
    return this.updateProvider((document) => {
      const provider = requireProvider(document, providerId)
      if (!provider.models.some((item) => item.id === modelId)) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_MODEL_NOT_FOUND,
          'The model was not found on this Provider.',
        )
      }
      if (enabled) {
        provider.disabledModelIds = provider.disabledModelIds.filter((id) => id !== modelId)
        return
      }
      if (
        document.titleModel.kind === 'fixed' &&
        document.titleModel.providerId === providerId &&
        document.titleModel.modelId === modelId
      ) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
          'Change the title summarization model before disabling this model.',
        )
      }
      if (!provider.disabledModelIds.includes(modelId)) {
        provider.disabledModelIds.push(modelId)
      }
      if (
        document.selectedModel?.providerId === providerId &&
        document.selectedModel.modelId === modelId
      ) {
        delete document.selectedModel
      }
    })
  }

  /** 更新模型声明的输入模态；未知模型或非法模态组合直接失败。 */
  private async setProviderModelInputModalities(
    providerId: string,
    modelId: string,
    inputModalities: readonly ModelInputModality[],
  ): Promise<ProviderSnapshot> {
    const modalities = normalizeModelInputModalities(inputModalities)
    return this.updateProvider((document) => {
      const provider = requireProvider(document, providerId)
      const model = provider.models.find((item) => item.id === modelId)
      if (!model) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_MODEL_NOT_FOUND,
          'The model was not found on this Provider.',
        )
      }
      model.inputModalities = modalities
    })
  }

  /** 选择全局模型；思考强度回到该模型声明的默认档位。 */
  private async selectProviderModel(
    providerId: string,
    modelId: string,
  ): Promise<ProviderSnapshot> {
    return this.updateProvider((document) => {
      const provider = requireProvider(document, providerId)
      const model = provider.models.find((item) => item.id === modelId)
      if (!model || provider.disabledModelIds.includes(modelId))
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_MODEL_NOT_FOUND,
          'The model was not found or is disabled on this Provider.',
        )
      document.selectedModel = {
        providerId,
        modelId: model.id,
        ...(model.defaultReasoningEffort === undefined
          ? {}
          : { reasoningEffort: model.defaultReasoningEffort }),
      }
    })
  }

  /** 更新全局选中模型的思考强度；模型未声明该档位时明确报错。 */
  private async setProviderReasoningEffort(
    effort: ProviderReasoningEffort | undefined,
  ): Promise<ProviderSnapshot> {
    return this.updateProvider((document) => {
      const selection = document.selectedModel
      if (!selection)
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_MODEL_NOT_FOUND,
          'Select a model before choosing a reasoning effort.',
        )
      const provider = requireProvider(document, selection.providerId)
      const model = provider.models.find((item) => item.id === selection.modelId)
      if (!model)
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_MODEL_NOT_FOUND,
          'Select a model before choosing a reasoning effort.',
        )
      if (effort !== undefined && !model.reasoningEfforts.includes(effort))
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
          'The selected model does not support this reasoning effort.',
        )
      if (effort === undefined) {
        document.selectedModel = { providerId: selection.providerId, modelId: selection.modelId }
      } else {
        document.selectedModel = {
          providerId: selection.providerId,
          modelId: selection.modelId,
          reasoningEffort: effort,
        }
      }
    })
  }

  /** 更新会话标题总结模型选择；固定模型必须指向模型池中未停用的池内模型。 */
  private async selectTitleModel(selection: TitleModelSelection): Promise<ProviderSnapshot> {
    return this.updateProvider((document) => {
      document.titleModel = normalizeTitleModelSelection(selection, document.providers)
    })
  }

  /** 读取网络搜索提供商状态。 */
  private async webSearchProviderSnapshot(): Promise<WebSearchProviderSnapshot> {
    return projectWebSearchProviderSnapshot(await this.settings.read())
  }

  /** 保存指定网络搜索提供商的 API Key；空值表示清除。 */
  private async saveWebSearchProviderApiKey(
    providerId: string,
    apiKey: string,
  ): Promise<WebSearchProviderSnapshot> {
    const descriptor = findWebSearchProvider(providerId)
    if (!descriptor) {
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        `The web search provider '${providerId}' was not found.`,
      )
    }
    const trimmed = apiKey.trim()
    const document = await this.settings.update((draft) => {
      const selection = draft.webSearchSelection
      if (
        trimmed.length === 0 &&
        descriptor.apiKeyRequired &&
        selection.kind === 'provider' &&
        selection.providerId === providerId
      ) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
          `Select another web search provider before clearing the ${descriptor.name} API key.`,
        )
      }
      const remaining = draft.webSearchProviders.filter((entry) => entry.id !== providerId)
      draft.webSearchProviders = trimmed
        ? [...remaining, { id: providerId, apiKey: trimmed }]
        : remaining
    })
    return projectWebSearchProviderSnapshot(document)
  }

  /** 切换网络搜索来源选择；需要 Key 的提供商必须先保存 Key。 */
  private async selectWebSearchProvider(
    selection: WebSearchSelection,
  ): Promise<WebSearchProviderSnapshot> {
    const document = await this.settings.update((draft) => {
      if (selection.kind === 'any') {
        draft.webSearchSelection = { kind: 'any' }
        return
      }
      const descriptor = findWebSearchProvider(selection.providerId)
      if (!descriptor) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
          `The web search provider '${selection.providerId}' was not found.`,
        )
      }
      const apiKey = draft.webSearchProviders
        .find((entry) => entry.id === selection.providerId)
        ?.apiKey.trim()
      if (
        !isWebSearchProviderUsable({
          apiKeyRequired: descriptor.apiKeyRequired,
          apiKeyConfigured: Boolean(apiKey),
        })
      ) {
        throw new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
          `Save a ${descriptor.name} API key before selecting it for web search.`,
        )
      }
      draft.webSearchSelection = { kind: 'provider', providerId: selection.providerId }
    })
    return projectWebSearchProviderSnapshot(document)
  }

  /** 宿主侧工具状态；页面再与本地图表工具合并。 */
  private async listHostTools(): Promise<AgentHostToolState> {
    const document = await this.settings.read()
    const disabled = document.disabledTools
    const isEnabled = (name: string): boolean => !disabled.includes(name)
    const hostTools: AgentToolView[] = [
      {
        name: WEB_SEARCH_TOOL_METADATA.name,
        label: WEB_SEARCH_TOOL_METADATA.label,
        description: WEB_SEARCH_TOOL_METADATA.description,
        enabled: isEnabled(WEB_SEARCH_TOOL_METADATA.name),
      },
      {
        name: ASK_USER_TOOL_METADATA.name,
        label: ASK_USER_TOOL_METADATA.label,
        description: ASK_USER_TOOL_METADATA.description,
        enabled: isEnabled(ASK_USER_TOOL_METADATA.name),
      },
    ]
    return { hostTools, disabledTools: disabled }
  }

  /** 持久化工具禁用状态；启用即从禁用集合移除，禁用即加入。 */
  private async setToolEnabled(name: string, enabled: boolean): Promise<void> {
    await this.settings.update((document) => {
      const disabled = new Set(document.disabledTools)
      if (enabled) disabled.delete(name)
      else disabled.add(name)
      document.disabledTools = [...disabled]
    })
  }

  /** 组装一次运行的完整工具表：模式只包执行期 gate，不裁剪工具。 */
  private async resolveTools(input: RunPlanInput): Promise<readonly RuntimeToolDefinition[]> {
    const source = this.runSources.get(input.sessionId)
    if (!source)
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
        `No Agent client declared tools for session ${input.sessionId}.`,
      )
    const document = await this.settings.read()
    const disabled = document.disabledTools
    const isEnabled = (name: string): boolean => !disabled.includes(name)
    const tools: RuntimeToolDefinition[] = []
    for (const descriptor of source.tools) {
      if (!isEnabled(descriptor.name)) continue
      tools.push(this.chartToolDefinition(source.clientId, descriptor))
    }
    for (const tool of this.hostToolDefinitions(source.clientId)) {
      if (isEnabled(tool.name)) tools.push(tool)
    }
    return tools.map((tool) => withToolFailureBoundary(withModeGate(tool, input.mode)))
  }

  /** 把页面声明的图表工具包装成宿主可执行的定义；执行经协议回路由。 */
  private chartToolDefinition(
    clientId: string,
    descriptor: ChartToolDescriptor,
  ): RuntimeToolDefinition {
    return {
      name: descriptor.name,
      label: descriptor.label,
      description: descriptor.description,
      parameters: descriptor.parameters,
      effect: descriptor.effect,
      executionMode: descriptor.effect === 'read' ? 'parallel' : 'sequential',
      execute: async (input, context): Promise<RuntimeToolResult> => {
        context.signal.throwIfAborted()
        return this.callClient(
          clientId,
          'tools.execute',
          {
            toolName: descriptor.name,
            input,
            sessionId: context.sessionId,
            runId: context.runId,
            toolCallId: context.toolCallId,
          },
          context.signal,
        )
      },
    }
  }

  /** 宿主原生工具：Web 搜索与提问。 */
  private hostToolDefinitions(clientId: string): readonly RuntimeToolDefinition[] {
    return [
      createWebSearchTool(this.webSearch),
      createAskUserTool({
        request: (request, context) => this.askClient(clientId, request, context),
        dismiss: (questionId) => this.dismissQuestion(clientId, questionId),
      }),
    ]
  }

  /** 把提问送回发起页并等待答复；失败时同步撤销页面上的提问。 */
  private async askClient(
    clientId: string,
    request: AskUserRequest,
    context: AskUserExecutionContext,
  ): Promise<AskUserOutcome> {
    try {
      return await this.callClient(clientId, 'questions.ask', {
        questionId: context.questionId,
        sessionId: context.sessionId,
        toolCallId: context.toolCallId,
        prompt: request.prompt,
        options: request.options,
        multiSelect: request.multiSelect,
      })
    } catch (error) {
      this.dismissQuestion(clientId, context.questionId)
      throw error
    }
  }

  /** 撤销页面上的一张待答提问卡片；页面收到后以 cancelled 结算原 RPC。 */
  private dismissQuestion(clientId: string, questionId: string): void {
    this.clients.get(clientId)?.({
      kind: 'question.dismiss',
      protocolVersion: AGENT_HOST_PROTOCOL_VERSION,
      questionId,
    })
  }

  /**
   * 向页面发起一次调用并等待应答。
   *
   * @param clientId 目标页面；未接入时立即失败。
   * @param method 页面方法名。
   * @param params 与页面方法一一对应的参数。
   * @param signal 结束等待的信号。
   */
  private callClient<K extends AgentClientMethodName>(
    clientId: string,
    method: K,
    params: AgentClientParams<K>,
    signal?: AbortSignal,
  ): Promise<AgentClientResult<K>> {
    const send = this.clients.get(clientId)
    if (!send)
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.TARGET_LOST,
        'The Agent client that started this run is gone.',
      )
    const id = this.createId()
    return new Promise<AgentClientResult<K>>((resolve, reject) => {
      const onAbort = (): void => {
        if (!this.pendingCalls.delete(id)) return
        send({
          kind: 'call.cancel',
          protocolVersion: AGENT_HOST_PROTOCOL_VERSION,
          requestId: id,
        })
        reject(
          new AgentRuntimeError(AGENT_RUNTIME_ERROR_CODES.ABORTED, 'The Agent call was aborted.'),
        )
      }
      const detach = (): void => signal?.removeEventListener('abort', onAbort)
      // 序列化边界：应答体由同一份代码在另一端构造，按声明的结果类型消费。
      this.pendingCalls.set(id, {
        resolve: (value) => resolve(value as AgentClientResult<K>),
        reject,
        detach,
      })
      signal?.addEventListener('abort', onAbort, { once: true })
      // 序列化边界：泛型方法名无法让编译器把 params 收窄到对应成员。
      send({
        kind: 'request',
        protocolVersion: AGENT_HOST_PROTOCOL_VERSION,
        id,
        method,
        params,
      } as AgentClientRequest)
    })
  }

  /** 惰性创建运行时；失败不缓存，下一次调用可以重试。 */
  private runtime(): Promise<AgentApplicationService> {
    this.runtimePromise ??= this.initializeRuntime().catch((error: unknown) => {
      this.runtimePromise = undefined
      throw toAgentRuntimeError(error)
    })
    return this.runtimePromise
  }

  /** 打开存储并装配应用服务。 */
  private async initializeRuntime(): Promise<AgentApplicationService> {
    const durable = await this.createSessions()
    try {
      const runtime = new AgentApplicationService({
        sessions: durable.sessions,
        createPlan: (input) => this.createPlan(input),
        titleGenerator: createTitleGenerator({
          settings: this.settings,
          support: this.support,
        }),
        imageProcessor: this.imageProcessor,
      })
      runtime.subscribe((event) => this.broadcast(event))
      if (!(await runtime.listSessions()).length) await runtime.createSession()
      this.durable = durable
      return runtime
    } catch (error) {
      await durable.close()
      throw error
    }
  }

  /** 计划构建入口；把支持层的异常统一收敛为运行时错误。 */
  private async createPlan(input: RunPlanInput): Promise<AgentRunPlan> {
    return this.support.createPlan(input)
  }

  /** 把工作区事件广播给所有已接入页面。 */
  private broadcast(event: AgentWorkspaceEvent): void {
    const notification = {
      kind: 'event' as const,
      protocolVersion: AGENT_HOST_PROTOCOL_VERSION,
      event: { ...event, protocolVersion: AGENT_UI_PROTOCOL_VERSION },
    }
    this.clients.forEach((send) => send(notification))
  }
}

/** 校验提供商名称在文档内唯一。 */
function requireUniqueProviderName(
  document: AgentSettingsDocument,
  name: string,
  exceptProviderId?: string,
): void {
  if (
    document.providers.some(
      (provider) => provider.name === name && provider.id !== exceptProviderId,
    )
  )
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
      'The Provider name is already in use.',
    )
}

/** 比较两份附加请求头是否等价。 */
function sameProviderHeaders(left: Record<string, string>, right: Record<string, string>): boolean {
  const keys = Object.keys(left)
  if (keys.length !== Object.keys(right).length) return false
  return keys.every((key) => left[key] === right[key])
}
