/**
 * 由 /protocol/v2/connector.schema.json 生成，禁止手改。
 * 重新生成：pnpm protocol:generate
 */

export type ConnectorProxyScheme = 'http' | 'socks5'
export type ConnectorNetworkConfig =
  DirectConnectorNetworkConfig | EnvironmentConnectorNetworkConfig | ManualConnectorNetworkConfig
export type ConnectorNetworkTestStage = 'proxy-connect' | 'proxy-handshake' | 'upstream'
export type ConnectorNetworkTestResult = ConnectorNetworkTestSuccess | ConnectorNetworkTestFailure

export interface KCQConnectorControlPlaneV2 {
  ConnectorProxyScheme: ConnectorProxyScheme
  ConnectorProxyEndpoint: ConnectorProxyEndpoint
  DirectConnectorNetworkConfig: DirectConnectorNetworkConfig
  EnvironmentConnectorNetworkConfig: EnvironmentConnectorNetworkConfig
  ManualConnectorNetworkConfig: ManualConnectorNetworkConfig
  ConnectorNetworkConfig: ConnectorNetworkConfig
  ConnectorNetworkTestStage: ConnectorNetworkTestStage
  ConnectorNetworkTestSuccess: ConnectorNetworkTestSuccess
  ConnectorNetworkTestFailure: ConnectorNetworkTestFailure
  ConnectorNetworkTestResult: ConnectorNetworkTestResult
}
export interface ConnectorProxyEndpoint {
  scheme: ConnectorProxyScheme
  host: string
  port: number
}
export interface DirectConnectorNetworkConfig {
  mode: 'direct'
}
export interface EnvironmentConnectorNetworkConfig {
  mode: 'environment'
}
export interface ManualConnectorNetworkConfig {
  mode: 'manual'
  proxy: ConnectorProxyEndpoint
}
export interface ConnectorNetworkTestSuccess {
  status: 'ok'
  latencyMs: number
}
export interface ConnectorNetworkTestFailure {
  status: 'failed'
  stage: ConnectorNetworkTestStage
  message: string
}

/** 运行时类型守卫由 protocol/v2/connector.schema.json 生成，禁止手改。 */

function isRecord(value: unknown): value is Record<string, unknown> {

  return typeof value === 'object' && value !== null && !Array.isArray(value)

}



export function isConnectorProxyScheme(value: unknown): value is ConnectorProxyScheme {
  return value === "http" || value === "socks5"
}

export function isConnectorProxyEndpoint(value: unknown): value is ConnectorProxyEndpoint {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "scheme" || key === "host" || key === "port")) return false
  if (!Object.hasOwn(value, "scheme")) return false
  if (!Object.hasOwn(value, "host")) return false
  if (!Object.hasOwn(value, "port")) return false
  if (!(isConnectorProxyScheme(value["scheme"]))) return false
  if (!((typeof value["host"] === 'string' && value["host"].length >= 1))) return false
  if (!((typeof value["port"] === 'number' && Number.isFinite(value["port"]) && Number.isInteger(value["port"]) && value["port"] >= 1 && value["port"] <= 65535))) return false
  return true
}

export function isDirectConnectorNetworkConfig(value: unknown): value is DirectConnectorNetworkConfig {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "mode")) return false
  if (!Object.hasOwn(value, "mode")) return false
  if (!(value["mode"] === "direct")) return false
  return true
}

export function isEnvironmentConnectorNetworkConfig(value: unknown): value is EnvironmentConnectorNetworkConfig {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "mode")) return false
  if (!Object.hasOwn(value, "mode")) return false
  if (!(value["mode"] === "environment")) return false
  return true
}

export function isManualConnectorNetworkConfig(value: unknown): value is ManualConnectorNetworkConfig {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "mode" || key === "proxy")) return false
  if (!Object.hasOwn(value, "mode")) return false
  if (!Object.hasOwn(value, "proxy")) return false
  if (!(value["mode"] === "manual")) return false
  if (!(isConnectorProxyEndpoint(value["proxy"]))) return false
  return true
}

export function isConnectorNetworkConfig(value: unknown): value is ConnectorNetworkConfig {
  return ((isDirectConnectorNetworkConfig(value) ? 1 : 0) + (isEnvironmentConnectorNetworkConfig(value) ? 1 : 0) + (isManualConnectorNetworkConfig(value) ? 1 : 0) === 1)
}

export function isConnectorNetworkTestStage(value: unknown): value is ConnectorNetworkTestStage {
  return value === "proxy-connect" || value === "proxy-handshake" || value === "upstream"
}

export function isConnectorNetworkTestSuccess(value: unknown): value is ConnectorNetworkTestSuccess {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "status" || key === "latencyMs")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!Object.hasOwn(value, "latencyMs")) return false
  if (!(value["status"] === "ok")) return false
  if (!((typeof value["latencyMs"] === 'number' && Number.isFinite(value["latencyMs"]) && Number.isInteger(value["latencyMs"]) && value["latencyMs"] >= 0))) return false
  return true
}

export function isConnectorNetworkTestFailure(value: unknown): value is ConnectorNetworkTestFailure {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "status" || key === "stage" || key === "message")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!Object.hasOwn(value, "stage")) return false
  if (!Object.hasOwn(value, "message")) return false
  if (!(value["status"] === "failed")) return false
  if (!(isConnectorNetworkTestStage(value["stage"]))) return false
  if (!((typeof value["message"] === 'string' && value["message"].length >= 1))) return false
  return true
}

export function isConnectorNetworkTestResult(value: unknown): value is ConnectorNetworkTestResult {
  return ((isConnectorNetworkTestSuccess(value) ? 1 : 0) + (isConnectorNetworkTestFailure(value) ? 1 : 0) === 1)
}