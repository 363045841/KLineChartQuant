/**
 * 由 /protocol/v2/extensions/options.schema.json 生成，禁止手改。
 * 重新生成：pnpm protocol:generate
 */

export type ExtensionId = 'option'
export type ExtensionVersion = '1'
export type OptionSurface = 'chain' | 'metrics' | 'ivHistory'
export type OptionVenue = 'deribit' | 'binance'
export type OptionType = 'call' | 'put'
export type OptionDataStatus = 'ok' | 'stale' | 'unavailable'
export type OptionResolution = 'minute' | 'hour' | 'day'

export interface KCQOptionDataExtensionV2 {
  ExtensionId: ExtensionId
  ExtensionVersion: ExtensionVersion
  OptionSurface: OptionSurface
  OptionVenue: OptionVenue
  OptionType: OptionType
  OptionDataStatus: OptionDataStatus
  OptionResolution: OptionResolution
  OptionCapabilities: OptionCapabilities
  OptionProbeData: OptionProbeData
  OptionResolveRequest: OptionResolveRequest
  OptionResolveData: OptionResolveData
  OptionChainRequest: OptionChainRequest
  OptionContract: OptionContract
  OptionChainData: OptionChainData
  OptionMetricsRequest: OptionMetricsRequest
  OptionMetricsRow: OptionMetricsRow
  OptionMetricsData: OptionMetricsData
  OptionIvHistoryRequest: OptionIvHistoryRequest
  OptionIvHistoryRow: OptionIvHistoryRow
  OptionIvHistoryData: OptionIvHistoryData
}
export interface OptionCapabilities {
  extension: ExtensionId
  extensionVersion: ExtensionVersion
  /**
   * @minItems 1
   */
  surfaces: [OptionSurface, ...OptionSurface[]]
  /**
   * 该数据端有采集的期权标的，例如 BTC、ETH。
   */
  underlyings?: string[]
  /**
   * 单次请求最多返回多少行或多少条合约。
   */
  maxRowsPerRequest?: number
  /**
   * 原始链的保留天数；分析结果按序列各自说明。
   */
  retentionDays?: number
}
export interface OptionProbeData {
  protocolVersion: '2'
  extension: ExtensionId
  extensionVersion: ExtensionVersion
  status: 'online' | 'degraded' | 'offline'
  /**
   * 毫秒时间戳。
   */
  checkedAt: number
  latencyMs?: number
  message?: string
  capabilities: OptionCapabilities
}
export interface OptionResolveRequest {
  /**
   * 图表品种代码，例如 BTCUSDT 或 BTCUSDT.P。
   */
  symbol: string
}
export interface OptionResolveData {
  symbol: string
  /**
   * 期权标的，例如 BTC；没有映射时为 null。
   */
  underlying: string | null
}
export interface OptionChainRequest {
  underlying: string
  /**
   * 只取该到期日的合约；省略表示最近一个到期日。
   */
  expiry?: string
  strikeMin?: number
  strikeMax?: number
  /**
   * 取该时刻最近的一条快照（毫秒）。省略表示当前时刻。
   */
  asOf?: number
  /**
   * 最多返回多少条合约；超过上限时显式标记 truncated。
   */
  limit?: number
}
export interface OptionContract {
  /**
   * 到期日（UTC）。
   */
  expiry: string
  strike: number
  type: OptionType
  bid: number | null
  ask: number | null
  last: number | null
  mark: number | null
  /**
   * 标记价隐含波动率，百分数（68.76 表示 68.76%）。
   */
  impliedVolatility: number | null
  delta: number | null
  gamma: number | null
  vega: number | null
  theta: number | null
  /**
   * 未平仓量，单位为基础资产。
   */
  openInterest: number
  volume: number | null
}
export interface OptionChainData {
  underlying: string
  /**
   * 采集时刻（毫秒，UTC）；没有快照时为 null。
   */
  capturedAt: number | null
  venue: 'deribit' | 'binance' | null
  /**
   * 快照的现货指数价；没有快照时为 null。
   */
  underlyingPrice: number | null
  contracts: OptionContract[]
  truncated: boolean
  status: OptionDataStatus
}
export interface OptionMetricsRequest {
  underlying: string
  days?: number
  resolution?: OptionResolution
  limit?: number
}
export interface OptionMetricsRow {
  underlying: string
  /**
   * 采集时刻（毫秒，UTC）。
   */
  capturedAt: number
  /**
   * 近月到期日（UTC）。
   */
  expiry: string
  /**
   * 距到期天数。
   */
  dte: number
  /**
   * 近月平值隐含波动率，百分数。
   */
  atmIv: number | null
  underlyingPrice: number
  gammaFlip: number | null
  gammaFlipSource: 'front-expiry' | 'all-expiries'
  callWall: number | null
  putWall: number | null
  callGammaWall: number | null
  putGammaWall: number | null
  maxPain: number | null
  sigmaLower: number | null
  sigmaUpper: number | null
  sigma2Lower: number | null
  sigma2Upper: number | null
  allExpiriesGammaFlip: number | null
  allExpiriesCallWall: number | null
  allExpiriesPutWall: number | null
  allExpiriesMaxPain: number | null
  putCallRatio: number | null
  allExpiriesPutCallRatio: number | null
}
export interface OptionMetricsData {
  underlying: string
  resolution: OptionResolution
  rows: OptionMetricsRow[]
  truncated: boolean
  status: OptionDataStatus
}
export interface OptionIvHistoryRequest {
  underlying: string
  days?: number
}
export interface OptionIvHistoryRow {
  underlying: string
  /**
   * UTC 日期。
   */
  day: string
  /**
   * 30 天常数到期的平值隐含波动率，百分数。
   */
  atmIv: number | null
  /**
   * 当天最短到期的平值隐含波动率，百分数，仅作参照。
   */
  frontIv: number | null
  /**
   * 25Δ 风险逆转，波动点。
   */
  riskReversal25d: number | null
  /**
   * 当天指数极差占中位数的比例。
   */
  indexSpreadRatio: number
}
export interface OptionIvHistoryData {
  underlying: string
  rows: OptionIvHistoryRow[]
  truncated: boolean
  status: OptionDataStatus
}
