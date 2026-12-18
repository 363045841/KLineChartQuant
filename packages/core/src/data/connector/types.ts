/**
 * Connector 出站网络配置的控制面契约。
 *
 * 代理配置归 Connector 所有；本模块只定义前端访问其本地控制接口的类型与客户端接口，
 * 不把代理状态写入行情注册表或持久化配置。
 */
import type {
  ConnectorNetworkConfig,
  ConnectorNetworkTestResult,
} from './generated.js'

export type {
  ConnectorNetworkConfig,
  ConnectorNetworkTestResult,
  ConnectorNetworkTestStage,
  ConnectorProxyEndpoint,
  ConnectorProxyScheme,
  DirectConnectorNetworkConfig,
  EnvironmentConnectorNetworkConfig,
  ManualConnectorNetworkConfig,
} from './generated.js'
export {
  isConnectorNetworkConfig,
  isConnectorNetworkTestResult,
} from './generated.js'

/** 控制面端点；与 Connector 的行情数据面路径并列，不进入行情协议 DTO。 */
export const CONNECTOR_NETWORK_ENDPOINTS = {
  network: '/api/v2/connector/network',
  test: '/api/v2/connector/network/test',
} as const

/** 读取、保存与测试 Connector 出站网络配置的客户端。 */
export interface ConnectorNetworkClient {
  /** 读取 Connector 当前生效的持久化配置。 */
  read(baseUrl: string, signal?: AbortSignal): Promise<ConnectorNetworkConfig>
  /** 全量替换配置；成功时 Connector 已持久化并热应用。 */
  save(baseUrl: string, config: ConnectorNetworkConfig, signal?: AbortSignal): Promise<void>
  /** 用候选配置发起真实上游连通性测试，不改变已保存配置。 */
  test(
    baseUrl: string,
    config: ConnectorNetworkConfig,
    signal?: AbortSignal,
  ): Promise<ConnectorNetworkTestResult>
}

/** HTTP 控制面客户端依赖；fetch 必须由宿主注入。 */
export interface HttpConnectorNetworkClientOptions {
  readonly fetchImpl: typeof fetch
}
