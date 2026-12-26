// 本文件实现搜索来源选择与“任意提供商”故障转移：固定来源直连，任意来源按冷却与会话偏好切换。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError } from '../../contracts/errors.js'
import { isWebSearchProviderUsable } from '../../contracts/web-search.js'
import {
  findWebSearchProvider,
  WEB_SEARCH_PROVIDERS,
} from '../web-search-providers.js'
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchRequest,
  WebSearchRuntimeSettings,
  WebSearchSource,
} from '../types.js'

/** 429 限流后的默认冷却时间。 */
const RATE_LIMIT_COOLDOWN_MS = 60_000
/** 额度耗尽后的默认冷却时间，与 OpenCode 保持一致。 */
const QUOTA_COOLDOWN_MS = 15 * 60_000

/** 一个被冷却的提供商及其最后一次错误。 */
interface ProviderCooldown {
  readonly until: number
  readonly error: AgentRuntimeError
}

/** 搜索服务依赖：配置读取、fetch 与测试可替换的时钟/随机源。 */
export interface WebSearchServiceOptions {
  readonly fetch: typeof globalThis.fetch
  readonly readSettings: () => Promise<WebSearchRuntimeSettings>
  readonly now?: () => number
  readonly random?: () => number
}

/**
 * 返回可触发故障转移的错误对应的冷却毫秒数。
 *
 * @param error 前一次搜索失败
 * @returns 冷却毫秒数；不可转移的错误返回 undefined
 */
function failoverCooldownMs(error: AgentRuntimeError): number | undefined {
  if (error.code === AGENT_RUNTIME_ERROR_CODES.PROVIDER_RATE_LIMITED) {
    return RATE_LIMIT_COOLDOWN_MS
  }
  if (error.code === AGENT_RUNTIME_ERROR_CODES.PROVIDER_QUOTA_EXCEEDED) {
    return QUOTA_COOLDOWN_MS
  }
  return undefined
}

/**
 * 网络搜索执行服务：实现 `WebSearchProvider` 契约并持有会话偏好与提供商冷却这两块内存临时状态。
 */
export class WebSearchService implements WebSearchProvider {
  private readonly fetchImplementation: typeof globalThis.fetch
  private readonly readSettings: () => Promise<WebSearchRuntimeSettings>
  private readonly now: () => number
  private readonly random: () => number
  /** 会话 id → 最近一次成功的提供商 id。 */
  private readonly preferred = new Map<string, string>()
  /** 提供商 id → 冷却截止时间与最后一次错误。 */
  private readonly cooldowns = new Map<string, ProviderCooldown>()

  constructor(options: WebSearchServiceOptions) {
    this.fetchImplementation = options.fetch
    this.readSettings = options.readSettings
    this.now = options.now ?? (() => Date.now())
    this.random = options.random ?? Math.random
  }

  /**
   * 按当前设置执行一次搜索；固定选择不转移，“任意提供商”遇到限流或额度错误时冷却并切换。
   *
   * @param request 搜索请求
   * @param context 调用上下文
   * @returns 标准化搜索来源
   */
  async search(
    request: WebSearchRequest,
    context: WebSearchContext,
  ): Promise<readonly WebSearchSource[]> {
    context.signal.throwIfAborted()
    const settings = await this.readSettings()
    context.signal.throwIfAborted()

    if (settings.selection.kind === 'provider') {
      const descriptor = this.requireDescriptor(settings.selection.providerId)
      this.requireUsable(descriptor, settings)
      const sources = await this.createProvider(descriptor, settings).search(request, context)
      context.signal.throwIfAborted()
      return sources
    }

    const usable = WEB_SEARCH_PROVIDERS.filter((descriptor) =>
      this.isUsable(descriptor, settings),
    )
    if (usable.length === 0) {
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        'No web search provider is configured.',
      )
    }

    this.pruneCooldowns()
    const attempted = new Set<string>()
    let descriptor = this.pickProvider(usable, context.sessionId, attempted)
    if (!descriptor) {
      throw (
        this.coolingError(usable) ??
        new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
          'No web search provider is available.',
        )
      )
    }

    let lastError: AgentRuntimeError | undefined
    while (descriptor) {
      attempted.add(descriptor.id)
      try {
        const sources = await this.createProvider(descriptor, settings).search(request, context)
        context.signal.throwIfAborted()
        this.preferred.set(context.sessionId, descriptor.id)
        return sources
      } catch (error) {
        context.signal.throwIfAborted()
        if (!(error instanceof AgentRuntimeError)) throw error
        const cooldownMs = failoverCooldownMs(error)
        if (cooldownMs === undefined) throw error
        this.cooldowns.set(descriptor.id, {
          until: this.now() + cooldownMs,
          error,
        })
        lastError = error
        descriptor = this.pickProvider(usable, context.sessionId, attempted)
      }
    }
    throw (
      lastError ??
      new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        'No web search provider is available.',
      )
    )
  }

  /**
   * 清理某个会话的提供商标记；会话删除时调用，避免内存表无限增长。
   *
   * @param sessionId 会话 id
   */
  forgetSession(sessionId: string): void {
    this.preferred.delete(sessionId)
  }

  /** 读取提供商描述符；缺失时显式报未配置，不做回退。 */
  private requireDescriptor(providerId: string): WebSearchProviderDescriptor {
    const descriptor = findWebSearchProvider(providerId)
    if (!descriptor) {
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
        `The web search provider '${providerId}' was not found.`,
      )
    }
    return descriptor
  }

  /** 读取已保存的 API Key；空字符串视为未配置。 */
  private credentialKey(
    settings: WebSearchRuntimeSettings,
    providerId: string,
  ): string | undefined {
    const apiKey = settings.credentials.find((entry) => entry.id === providerId)?.apiKey.trim()
    return apiKey === undefined || apiKey.length === 0 ? undefined : apiKey
  }

  /** 判断提供商在给定配置下是否可用。 */
  private isUsable(
    descriptor: WebSearchProviderDescriptor,
    settings: WebSearchRuntimeSettings,
  ): boolean {
    return isWebSearchProviderUsable({
      apiKeyRequired: descriptor.apiKeyRequired,
      apiKeyConfigured: this.credentialKey(settings, descriptor.id) !== undefined,
    })
  }

  /** 固定选择指向不可用提供商时显式失败。 */
  private requireUsable(
    descriptor: WebSearchProviderDescriptor,
    settings: WebSearchRuntimeSettings,
  ): void {
    if (this.isUsable(descriptor, settings)) return
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
      `Save a ${descriptor.name} API key before using it for web search.`,
    )
  }

  /** 用当前凭据创建提供商执行器。 */
  private createProvider(
    descriptor: WebSearchProviderDescriptor,
    settings: WebSearchRuntimeSettings,
  ): WebSearchProvider {
    const apiKey = this.credentialKey(settings, descriptor.id)
    return descriptor.create({
      fetch: this.fetchImplementation,
      ...(apiKey === undefined ? {} : { apiKey }),
    })
  }

  /** 清理已经到期的冷却记录。 */
  private pruneCooldowns(): void {
    const now = this.now()
    for (const [providerId, cooldown] of this.cooldowns) {
      if (cooldown.until <= now) this.cooldowns.delete(providerId)
    }
  }

  /** 判断提供商当前是否仍在冷却。 */
  private isCooling(providerId: string, now: number): boolean {
    const cooldown = this.cooldowns.get(providerId)
    return cooldown !== undefined && cooldown.until > now
  }

  /**
   * 从未尝试且未冷却的候选中选一个：优先会话上一次成功的提供商，否则随机挑一个分摊额度压力。
   *
   * @param usable 可用提供商集合
   * @param sessionId 会话 id
   * @param attempted 本次查询已经尝试过的提供商
   * @returns 选中的提供商；没有候选时返回 undefined
   */
  private pickProvider(
    usable: readonly WebSearchProviderDescriptor[],
    sessionId: string,
    attempted: ReadonlySet<string>,
  ): WebSearchProviderDescriptor | undefined {
    const now = this.now()
    const available = usable.filter(
      (descriptor) => !attempted.has(descriptor.id) && !this.isCooling(descriptor.id, now),
    )
    if (available.length === 0) return undefined
    const preferredId = this.preferred.get(sessionId)
    if (preferredId !== undefined) {
      const preferred = available.find((descriptor) => descriptor.id === preferredId)
      if (preferred) return preferred
    }
    const index = Math.min(available.length - 1, Math.floor(this.random() * available.length))
    return available[index]
  }

  /** 所有可用提供商都在冷却时，返回其中一个已记录的错误。 */
  private coolingError(
    usable: readonly WebSearchProviderDescriptor[],
  ): AgentRuntimeError | undefined {
    const now = this.now()
    for (const descriptor of usable) {
      const cooldown = this.cooldowns.get(descriptor.id)
      if (cooldown !== undefined && cooldown.until > now) return cooldown.error
    }
    return undefined
  }
}
