/** 行情管理实例的连接、策略、配置持久化与探测契约。 */
import type {
  MarketDataProvider,
  MarketDataSourceConfig,
  SourceCapabilities,
} from '../provider/types.js'
import type { StreamChannel } from '../stream/types.js'
import type { ConnectorNetworkClient } from '../connector/types.js'

/** 行情宿主可注入的外部能力；Connector 网络控制面由组合根装配。 */
export interface MarketDataContextDeps {
  readonly connectorNetwork?: ConnectorNetworkClient
}

/** 一个 Connector 实例；版本随生效地址变化，供请求与缓存判定身份。 */
export interface MarketConnection {
  readonly id: string
  readonly defaultBaseUrl?: string
  readonly baseUrl?: string
  readonly editable: boolean
  readonly version: number
}

/** 注册表的权威状态；配置更新通过替换快照发布。 */
export interface MarketRegistryState {
  readonly providers: ReadonlyMap<string, MarketDataProvider>
  readonly policies: ReadonlyMap<string, Readonly<Omit<MarketDataSourceConfig, 'baseUrl'>>>
  readonly connections: ReadonlyMap<string, MarketConnection>
}

/** 可交给宿主持久化的配置，不包含凭据和探测结果。 */
export interface MarketDataConfiguration {
  readonly connections: Readonly<Record<string, { readonly baseUrl?: string }>>
  readonly policies: Readonly<
    Record<
      string,
      {
        readonly enabled: boolean
        readonly searchEnabled: boolean
        readonly priority: number
      }
    >
  >
}

/** 每个 Provider 的可用性；连接可达不等于所有上游 Provider 可用。 */
export interface MarketProviderHealth {
  readonly status: 'checking' | 'online' | 'offline' | 'degraded'
  readonly checkedAt: number
  readonly connectionVersion: number
  readonly latencyMs?: number
  readonly message?: string
  /** 最近一次探测得到的 Connector 能力观测；只做展示与源列表，不参与路由。 */
  readonly observedCapabilities?: SourceCapabilities
  /** 最近一次探测得到的市场模型；运行时注册进会话表。 */
  readonly marketModels?: ReadonlyArray<import('../provider/types.js').MarketModel>
}

export interface MarketHealthOptions {
  readonly names?: ReadonlySet<string>
  readonly force?: boolean
}

/** Core 唯一的源目录视图；UI、Agent 与设置页共同消费这一份派生结果。 */
export interface MarketSourceView {
  readonly id: string
  readonly displayName: string
  readonly description?: string
  /** 共用一个 Connector 的连接 ID。 */
  readonly connectionId: string
  readonly enabled: boolean
  readonly priority: number
  /** 是否存在品种目录。 */
  readonly catalog: boolean
  /** 是否参与品种搜索（目录存在且搜索策略启用）。 */
  readonly searchable: boolean
  readonly status: 'checking' | 'online' | 'offline' | 'degraded'
  readonly latencyMs?: number
  /** 展示用能力：探测观测优先、注册声明兜底，消费者不再自行拼接。 */
  readonly capabilities?: SourceCapabilities
  /** 已装配的实时通道；来自 Provider 结构，探测结果不参与。 */
  readonly streams: ReadonlyArray<StreamChannel>
  /** Agent 按取数能力筛选源时的判定；声明缺失时按已装配模块兜底。 */
  readonly serves: {
    readonly bars: boolean
    readonly timeShare: boolean
  }
}
