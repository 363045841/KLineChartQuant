/**
 * 行情宿主的唯一持有者：注册表、实时连接与健康检查共享同一份权威快照。
 *
 * 宿主只装配数据源与管理配置；连接实现由 Provider 声明，页面恢复等宿主行为
 * 留在组合根，Core 不再探测运行环境。健康探测只由宿主显式调用，注册、改址和
 * 配置恢复都不会自动触发网络请求。
 */
import { ERROR_CODES, GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { batch, computed, type ReadonlySignal } from '@/foundation/reactivity/signal.js'
import { createRegisteredDataSource } from '../provider/impl/registeredDataSource.js'
import { INSTRUMENT_LOOKUP_CANDIDATE_LIMIT } from '../provider/instrumentSearch.js'
import { MarketDataProviderRegistry } from '../provider/registry.js'
import type { MarketDataSource } from '../provider/types.js'
import type { ConnectorNetworkConfig } from '../connector/types.js'
import type { MarketDataContextDeps } from './types.js'
import { createStreamRegistry } from '../stream/impl/registry.js'
import type { StreamRegistry } from '../stream/types.js'
import type { MarketDataConfiguration, MarketSourceView } from './types.js'
import { normalizeConnectionUrl } from './impl/connection.js'
import { MarketDataHealth } from './impl/health.js'
import { participatesInSearch } from './impl/policy.js'
import { projectSourceViews } from './impl/sourceViews.js'

/** 连接、Provider 目录和策略共享注册表中的权威快照。 */
export class MarketDataContext {
  private readonly registrations = new Set<() => void>()
  private disposed = false

  /** 注册宿主数据源；返回幂等注销函数，取消该来源的在途查询和实时订阅。 */
  registerDataSource(source: MarketDataSource): () => void {
    if (this.disposed)
      throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_STATE, 'Market data host is disposed')
    const registration = createRegisteredDataSource(source)
    this.registry.register(registration.provider)
    const unregister = () => {
      if (!this.registrations.delete(unregister)) return
      registration.dispose()
      this.registry.unregister(source.id)
    }
    this.registrations.add(unregister)
    return unregister
  }

  /** 按来源及稳定 ID 解析品种，不使用全局默认源猜测。 */
  async resolveInstrument(source: string, id: string, signal?: AbortSignal, symbol?: string) {
    const provider = this.registry.getRequired(source)
    if (provider.catalog?.resolve) return provider.catalog.resolve(id, signal)
    // 旧协议按代码检索，只采用与存档身份完全相同的结果。
    if (provider.catalog && symbol) {
      const instruments = await provider.catalog.search({
        keyword: symbol,
        limit: INSTRUMENT_LOOKUP_CANDIDATE_LIMIT,
        signal,
      })
      const instrument = instruments.find((item) => item.id === id && item.source === source)
      if (instrument) return instrument
    }
    throw new KLineChartError(ERROR_CODES.INSTRUMENT_NOT_FOUND, `找不到品种 ${source} / ${id}`)
  }
  readonly health: MarketDataHealth
  readonly configuration: ReadonlySignal<MarketDataConfiguration>

  /** 宿主共享的实时连接注册表；图表与自选共用同一份连接。 */
  readonly stream: StreamRegistry
  /** 注册表与健康观测的唯一源目录投影；UI、Agent 只订阅这一份。 */
  readonly sources: ReadonlySignal<ReadonlyArray<MarketSourceView>>

  constructor(
    readonly registry = new MarketDataProviderRegistry(),
    private readonly deps: MarketDataContextDeps = {},
  ) {
    this.health = new MarketDataHealth(registry)
    this.health = new MarketDataHealth(registry)
    this.sources = computed(() =>
      projectSourceViews(this.registry.state(), this.health.state()),
    )
    this.stream = createStreamRegistry({
      createTransport: (request, handlers) => {
        const provider = registry.getRequired(request.source)
        const transport = provider.streams?.[request.channel]
        // 数据源没有该通道时明确失败，不退回到某种通用连接实现。
        if (transport === undefined)
          throw new KLineChartError(
            GENERIC_ERROR_CODES.INVALID_STATE,
            `[${request.source}] does not declare a ${request.channel} stream`,
          )
        return transport(request, handlers)
      },
    })
    const read = (): MarketDataConfiguration => {
      const state = registry.state()
      return {
        connections: Object.fromEntries(
          [...state.connections].map(([id, connection]) => [
            id,
            {
              ...(connection.baseUrl === undefined ? {} : { baseUrl: connection.baseUrl }),
            },
          ]),
        ),
        policies: Object.fromEntries(
          [...state.policies].map(([id, policy]) => [
            id,
            {
              enabled: policy.enabled,
              searchEnabled: participatesInSearch(policy),
              priority: policy.priority,
            },
          ]),
        ),
      }
    }
    this.configuration = Object.assign(read, { peek: read, subscribe: registry.state.subscribe })
  }

  /** 提交完整连接地址；宿主管理的连接不允许从管理界面修改。 */
  applyConnection(connectionId: string, baseUrl: string | undefined): void {
    const connection = this.registry.state.peek().connections.get(connectionId)
    if (!connection?.editable)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_STATE,
        `Connection is not editable: ${connectionId}`,
      )
    this.registry.setConnection(connectionId, baseUrl)
  }

  /** 宿主恢复配置；只恢复当前目录中的实体，已停用的数据源不会被重新注册。 */
  restore(configuration: MarketDataConfiguration): void {
    // 全部校验通过才进入 batch，失败时不会留下半份生效配置。
    for (const [id, value] of Object.entries(configuration.connections)) {
      if (this.registry.state.peek().connections.get(id)?.editable)
        normalizeConnectionUrl(value.baseUrl)
    }
    for (const [id, policy] of Object.entries(configuration.policies)) {
      if (this.registry.get(id) && !Number.isFinite(policy.priority))
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, 'priority must be finite')
    }
    batch(() => {
      for (const [id, value] of Object.entries(configuration.connections)) {
        if (this.registry.state.peek().connections.get(id)?.editable)
          this.applyConnection(id, value.baseUrl)
      }
      for (const [id, policy] of Object.entries(configuration.policies)) {
        if (this.registry.get(id)) this.registry.setConfig(id, policy)
      }
    })
  }

  /** 由宿主释放；图表卸载不销毁共享实例。 */
  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    this.stream.dispose()
    for (const unregister of this.registrations) unregister()
    this.health.dispose()
  }

  /** 取 Connector 控制面客户端；未装配时显式失败，不猜测宿主 fetch。 */
  private connectorNetworkClient() {
    if (this.disposed)
      throw new KLineChartError(GENERIC_ERROR_CODES.DISPOSED, 'Market data host is disposed')
    const client = this.deps.connectorNetwork
    if (!client)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_STATE,
        'Connector network client is not configured',
      )
    return client
  }

  /** 解析连接的有效地址；Connector 控制面与数据面共用同一个连接地址。 */
  private connectionBaseUrl(connectionId: string): string {
    const connection = this.registry.state.peek().connections.get(connectionId)
    if (!connection)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.NOT_REGISTERED,
        `Unknown connection: ${connectionId}`,
      )
    const baseUrl = connection.baseUrl ?? connection.defaultBaseUrl
    if (baseUrl === undefined)
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_STATE,
        `Connection has no base URL: ${connectionId}`,
      )
    return baseUrl
  }

  /** 读取指定连接的 Connector 出站网络配置。 */
  readConnectorNetwork(connectionId: string, signal?: AbortSignal) {
    return this.connectorNetworkClient().read(this.connectionBaseUrl(connectionId), signal)
  }

  /** 保存指定连接的 Connector 出站网络配置；Connector 负责持久化与热应用。 */
  saveConnectorNetwork(connectionId: string, config: ConnectorNetworkConfig, signal?: AbortSignal) {
    return this.connectorNetworkClient().save(this.connectionBaseUrl(connectionId), config, signal)
  }

  /** 用候选配置测试指定连接的出站连通性。 */
  testConnectorNetwork(connectionId: string, config: ConnectorNetworkConfig, signal?: AbortSignal) {
    return this.connectorNetworkClient().test(this.connectionBaseUrl(connectionId), config, signal)
  }
}

/** 创建独立行情宿主；公开注册 API 复用同一管理实例。 */
export function createMarketDataHost(): MarketDataContext {
  return new MarketDataContext()
}
