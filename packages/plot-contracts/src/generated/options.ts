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
  /**
   * 时间窗起点（epoch 毫秒，UTC），包含该时刻。
   */
  from?: number
  /**
   * 时间窗终点（epoch 毫秒，UTC），不包含该时刻。
   */
  to?: number
  /**
   * 时间过滤后只返回最新的 limit 行；窗口内更早的行被丢弃时 truncated=true。
   */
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

/** 运行时类型守卫由 protocol/v2/extensions/options.schema.json 生成，禁止手改。 */

function isRecord(value: unknown): value is Record<string, unknown> {

  return typeof value === 'object' && value !== null && !Array.isArray(value)

}



const PATTERN_0 = new RegExp("^[0-9]{4}-[0-9]{2}-[0-9]{2}$")

export function isExtensionId(value: unknown): value is ExtensionId {
  return value === "option"
}

export function isExtensionVersion(value: unknown): value is ExtensionVersion {
  return value === "1"
}

export function isOptionSurface(value: unknown): value is OptionSurface {
  return value === "chain" || value === "metrics" || value === "ivHistory"
}

export function isOptionVenue(value: unknown): value is OptionVenue {
  return value === "deribit" || value === "binance"
}

export function isOptionType(value: unknown): value is OptionType {
  return value === "call" || value === "put"
}

export function isOptionDataStatus(value: unknown): value is OptionDataStatus {
  return value === "ok" || value === "stale" || value === "unavailable"
}

export function isOptionResolution(value: unknown): value is OptionResolution {
  return value === "minute" || value === "hour" || value === "day"
}

export function isOptionCapabilities(value: unknown): value is OptionCapabilities {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "extension" || key === "extensionVersion" || key === "surfaces" || key === "underlyings" || key === "maxRowsPerRequest" || key === "retentionDays")) return false
  if (!Object.hasOwn(value, "extension")) return false
  if (!Object.hasOwn(value, "extensionVersion")) return false
  if (!Object.hasOwn(value, "surfaces")) return false
  if (!(isExtensionId(value["extension"]))) return false
  if (!(isExtensionVersion(value["extensionVersion"]))) return false
  if (!((Array.isArray(value["surfaces"]) && value["surfaces"].length >= 1 && new Set(value["surfaces"]).size === value["surfaces"].length && value["surfaces"].every((item) => isOptionSurface(item))))) return false
  if (value["underlyings"] !== undefined && !((Array.isArray(value["underlyings"]) && new Set(value["underlyings"]).size === value["underlyings"].length && value["underlyings"].every((item) => (typeof item === 'string' && item.length >= 1))))) return false
  if (value["maxRowsPerRequest"] !== undefined && !((typeof value["maxRowsPerRequest"] === 'number' && Number.isFinite(value["maxRowsPerRequest"]) && Number.isInteger(value["maxRowsPerRequest"]) && value["maxRowsPerRequest"] >= 1))) return false
  if (value["retentionDays"] !== undefined && !((typeof value["retentionDays"] === 'number' && Number.isFinite(value["retentionDays"]) && Number.isInteger(value["retentionDays"]) && value["retentionDays"] >= 1))) return false
  return true
}

export function isOptionProbeData(value: unknown): value is OptionProbeData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "protocolVersion" || key === "extension" || key === "extensionVersion" || key === "status" || key === "checkedAt" || key === "message" || key === "capabilities")) return false
  if (!Object.hasOwn(value, "protocolVersion")) return false
  if (!Object.hasOwn(value, "extension")) return false
  if (!Object.hasOwn(value, "extensionVersion")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!Object.hasOwn(value, "checkedAt")) return false
  if (!Object.hasOwn(value, "capabilities")) return false
  if (!(value["protocolVersion"] === "2")) return false
  if (!(isExtensionId(value["extension"]))) return false
  if (!(isExtensionVersion(value["extensionVersion"]))) return false
  if (!(value["status"] === "online" || value["status"] === "degraded" || value["status"] === "offline")) return false
  if (!((typeof value["checkedAt"] === 'number' && Number.isFinite(value["checkedAt"]) && Number.isInteger(value["checkedAt"])))) return false
  if (value["message"] !== undefined && !((typeof value["message"] === 'string'))) return false
  if (!(isOptionCapabilities(value["capabilities"]))) return false
  return true
}

export function isOptionResolveRequest(value: unknown): value is OptionResolveRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "symbol")) return false
  if (!Object.hasOwn(value, "symbol")) return false
  if (!((typeof value["symbol"] === 'string' && value["symbol"].length >= 1))) return false
  return true
}

export function isOptionResolveData(value: unknown): value is OptionResolveData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "symbol" || key === "underlying")) return false
  if (!Object.hasOwn(value, "symbol")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!((typeof value["symbol"] === 'string' && value["symbol"].length >= 1))) return false
  if (!(((typeof value["underlying"] === 'string') || value["underlying"] === null))) return false
  return true
}

export function isOptionChainRequest(value: unknown): value is OptionChainRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "expiry" || key === "strikeMin" || key === "strikeMax" || key === "asOf" || key === "limit")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (value["expiry"] !== undefined && !((typeof value["expiry"] === 'string' && PATTERN_0.test(value["expiry"])))) return false
  if (value["strikeMin"] !== undefined && !((typeof value["strikeMin"] === 'number' && Number.isFinite(value["strikeMin"]) && value["strikeMin"] > 0))) return false
  if (value["strikeMax"] !== undefined && !((typeof value["strikeMax"] === 'number' && Number.isFinite(value["strikeMax"]) && value["strikeMax"] > 0))) return false
  if (value["asOf"] !== undefined && !((typeof value["asOf"] === 'number' && Number.isFinite(value["asOf"]) && Number.isInteger(value["asOf"]) && value["asOf"] >= 0))) return false
  if (value["limit"] !== undefined && !((typeof value["limit"] === 'number' && Number.isFinite(value["limit"]) && Number.isInteger(value["limit"]) && value["limit"] >= 1))) return false
  return true
}

export function isOptionContract(value: unknown): value is OptionContract {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "expiry" || key === "strike" || key === "type" || key === "bid" || key === "ask" || key === "last" || key === "mark" || key === "impliedVolatility" || key === "delta" || key === "gamma" || key === "vega" || key === "theta" || key === "openInterest" || key === "volume")) return false
  if (!Object.hasOwn(value, "expiry")) return false
  if (!Object.hasOwn(value, "strike")) return false
  if (!Object.hasOwn(value, "type")) return false
  if (!Object.hasOwn(value, "bid")) return false
  if (!Object.hasOwn(value, "ask")) return false
  if (!Object.hasOwn(value, "last")) return false
  if (!Object.hasOwn(value, "mark")) return false
  if (!Object.hasOwn(value, "impliedVolatility")) return false
  if (!Object.hasOwn(value, "delta")) return false
  if (!Object.hasOwn(value, "gamma")) return false
  if (!Object.hasOwn(value, "vega")) return false
  if (!Object.hasOwn(value, "theta")) return false
  if (!Object.hasOwn(value, "openInterest")) return false
  if (!Object.hasOwn(value, "volume")) return false
  if (!((typeof value["expiry"] === 'string' && PATTERN_0.test(value["expiry"])))) return false
  if (!((typeof value["strike"] === 'number' && Number.isFinite(value["strike"]) && value["strike"] > 0))) return false
  if (!(isOptionType(value["type"]))) return false
  if (!(((typeof value["bid"] === 'number' && Number.isFinite(value["bid"])) || value["bid"] === null))) return false
  if (!(((typeof value["ask"] === 'number' && Number.isFinite(value["ask"])) || value["ask"] === null))) return false
  if (!(((typeof value["last"] === 'number' && Number.isFinite(value["last"])) || value["last"] === null))) return false
  if (!(((typeof value["mark"] === 'number' && Number.isFinite(value["mark"])) || value["mark"] === null))) return false
  if (!(((typeof value["impliedVolatility"] === 'number' && Number.isFinite(value["impliedVolatility"])) || value["impliedVolatility"] === null))) return false
  if (!(((typeof value["delta"] === 'number' && Number.isFinite(value["delta"])) || value["delta"] === null))) return false
  if (!(((typeof value["gamma"] === 'number' && Number.isFinite(value["gamma"])) || value["gamma"] === null))) return false
  if (!(((typeof value["vega"] === 'number' && Number.isFinite(value["vega"])) || value["vega"] === null))) return false
  if (!(((typeof value["theta"] === 'number' && Number.isFinite(value["theta"])) || value["theta"] === null))) return false
  if (!((typeof value["openInterest"] === 'number' && Number.isFinite(value["openInterest"]) && value["openInterest"] >= 0))) return false
  if (!(((typeof value["volume"] === 'number' && Number.isFinite(value["volume"]) && value["volume"] >= 0) || value["volume"] === null))) return false
  return true
}

export function isOptionChainData(value: unknown): value is OptionChainData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "capturedAt" || key === "venue" || key === "underlyingPrice" || key === "contracts" || key === "truncated" || key === "status")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!Object.hasOwn(value, "capturedAt")) return false
  if (!Object.hasOwn(value, "venue")) return false
  if (!Object.hasOwn(value, "underlyingPrice")) return false
  if (!Object.hasOwn(value, "contracts")) return false
  if (!Object.hasOwn(value, "truncated")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (!(((typeof value["capturedAt"] === 'number' && Number.isFinite(value["capturedAt"]) && Number.isInteger(value["capturedAt"])) || value["capturedAt"] === null))) return false
  if (!(value["venue"] === "deribit" || value["venue"] === "binance" || value["venue"] === null)) return false
  if (!(((typeof value["underlyingPrice"] === 'number' && Number.isFinite(value["underlyingPrice"])) || value["underlyingPrice"] === null))) return false
  if (!((Array.isArray(value["contracts"]) && value["contracts"].every((item) => isOptionContract(item))))) return false
  if (!(typeof value["truncated"] === 'boolean')) return false
  if (!(isOptionDataStatus(value["status"]))) return false
  return true
}

export function isOptionMetricsRequest(value: unknown): value is OptionMetricsRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "days" || key === "resolution" || key === "from" || key === "to" || key === "limit")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (value["days"] !== undefined && !((typeof value["days"] === 'number' && Number.isFinite(value["days"]) && Number.isInteger(value["days"]) && value["days"] >= 1))) return false
  if (value["resolution"] !== undefined && !(isOptionResolution(value["resolution"]))) return false
  if (value["from"] !== undefined && !((typeof value["from"] === 'number' && Number.isFinite(value["from"]) && Number.isInteger(value["from"]) && value["from"] >= 0))) return false
  if (value["to"] !== undefined && !((typeof value["to"] === 'number' && Number.isFinite(value["to"]) && Number.isInteger(value["to"]) && value["to"] >= 0))) return false
  if (value["limit"] !== undefined && !((typeof value["limit"] === 'number' && Number.isFinite(value["limit"]) && Number.isInteger(value["limit"]) && value["limit"] >= 1))) return false
  return true
}

export function isOptionMetricsRow(value: unknown): value is OptionMetricsRow {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "capturedAt" || key === "expiry" || key === "dte" || key === "atmIv" || key === "underlyingPrice" || key === "gammaFlip" || key === "gammaFlipSource" || key === "callWall" || key === "putWall" || key === "callGammaWall" || key === "putGammaWall" || key === "maxPain" || key === "sigmaLower" || key === "sigmaUpper" || key === "sigma2Lower" || key === "sigma2Upper" || key === "allExpiriesGammaFlip" || key === "allExpiriesCallWall" || key === "allExpiriesPutWall" || key === "allExpiriesMaxPain" || key === "putCallRatio" || key === "allExpiriesPutCallRatio")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!Object.hasOwn(value, "capturedAt")) return false
  if (!Object.hasOwn(value, "expiry")) return false
  if (!Object.hasOwn(value, "dte")) return false
  if (!Object.hasOwn(value, "atmIv")) return false
  if (!Object.hasOwn(value, "underlyingPrice")) return false
  if (!Object.hasOwn(value, "gammaFlip")) return false
  if (!Object.hasOwn(value, "gammaFlipSource")) return false
  if (!Object.hasOwn(value, "callWall")) return false
  if (!Object.hasOwn(value, "putWall")) return false
  if (!Object.hasOwn(value, "callGammaWall")) return false
  if (!Object.hasOwn(value, "putGammaWall")) return false
  if (!Object.hasOwn(value, "maxPain")) return false
  if (!Object.hasOwn(value, "sigmaLower")) return false
  if (!Object.hasOwn(value, "sigmaUpper")) return false
  if (!Object.hasOwn(value, "sigma2Lower")) return false
  if (!Object.hasOwn(value, "sigma2Upper")) return false
  if (!Object.hasOwn(value, "allExpiriesGammaFlip")) return false
  if (!Object.hasOwn(value, "allExpiriesCallWall")) return false
  if (!Object.hasOwn(value, "allExpiriesPutWall")) return false
  if (!Object.hasOwn(value, "allExpiriesMaxPain")) return false
  if (!Object.hasOwn(value, "putCallRatio")) return false
  if (!Object.hasOwn(value, "allExpiriesPutCallRatio")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (!((typeof value["capturedAt"] === 'number' && Number.isFinite(value["capturedAt"]) && Number.isInteger(value["capturedAt"])))) return false
  if (!((typeof value["expiry"] === 'string' && PATTERN_0.test(value["expiry"])))) return false
  if (!((typeof value["dte"] === 'number' && Number.isFinite(value["dte"]) && value["dte"] >= 0))) return false
  if (!(((typeof value["atmIv"] === 'number' && Number.isFinite(value["atmIv"])) || value["atmIv"] === null))) return false
  if (!((typeof value["underlyingPrice"] === 'number' && Number.isFinite(value["underlyingPrice"]) && value["underlyingPrice"] > 0))) return false
  if (!(((typeof value["gammaFlip"] === 'number' && Number.isFinite(value["gammaFlip"])) || value["gammaFlip"] === null))) return false
  if (!(value["gammaFlipSource"] === "front-expiry" || value["gammaFlipSource"] === "all-expiries")) return false
  if (!(((typeof value["callWall"] === 'number' && Number.isFinite(value["callWall"])) || value["callWall"] === null))) return false
  if (!(((typeof value["putWall"] === 'number' && Number.isFinite(value["putWall"])) || value["putWall"] === null))) return false
  if (!(((typeof value["callGammaWall"] === 'number' && Number.isFinite(value["callGammaWall"])) || value["callGammaWall"] === null))) return false
  if (!(((typeof value["putGammaWall"] === 'number' && Number.isFinite(value["putGammaWall"])) || value["putGammaWall"] === null))) return false
  if (!(((typeof value["maxPain"] === 'number' && Number.isFinite(value["maxPain"])) || value["maxPain"] === null))) return false
  if (!(((typeof value["sigmaLower"] === 'number' && Number.isFinite(value["sigmaLower"])) || value["sigmaLower"] === null))) return false
  if (!(((typeof value["sigmaUpper"] === 'number' && Number.isFinite(value["sigmaUpper"])) || value["sigmaUpper"] === null))) return false
  if (!(((typeof value["sigma2Lower"] === 'number' && Number.isFinite(value["sigma2Lower"])) || value["sigma2Lower"] === null))) return false
  if (!(((typeof value["sigma2Upper"] === 'number' && Number.isFinite(value["sigma2Upper"])) || value["sigma2Upper"] === null))) return false
  if (!(((typeof value["allExpiriesGammaFlip"] === 'number' && Number.isFinite(value["allExpiriesGammaFlip"])) || value["allExpiriesGammaFlip"] === null))) return false
  if (!(((typeof value["allExpiriesCallWall"] === 'number' && Number.isFinite(value["allExpiriesCallWall"])) || value["allExpiriesCallWall"] === null))) return false
  if (!(((typeof value["allExpiriesPutWall"] === 'number' && Number.isFinite(value["allExpiriesPutWall"])) || value["allExpiriesPutWall"] === null))) return false
  if (!(((typeof value["allExpiriesMaxPain"] === 'number' && Number.isFinite(value["allExpiriesMaxPain"])) || value["allExpiriesMaxPain"] === null))) return false
  if (!(((typeof value["putCallRatio"] === 'number' && Number.isFinite(value["putCallRatio"])) || value["putCallRatio"] === null))) return false
  if (!(((typeof value["allExpiriesPutCallRatio"] === 'number' && Number.isFinite(value["allExpiriesPutCallRatio"])) || value["allExpiriesPutCallRatio"] === null))) return false
  return true
}

export function isOptionMetricsData(value: unknown): value is OptionMetricsData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "resolution" || key === "rows" || key === "truncated" || key === "status")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!Object.hasOwn(value, "resolution")) return false
  if (!Object.hasOwn(value, "rows")) return false
  if (!Object.hasOwn(value, "truncated")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (!(isOptionResolution(value["resolution"]))) return false
  if (!((Array.isArray(value["rows"]) && value["rows"].every((item) => isOptionMetricsRow(item))))) return false
  if (!(typeof value["truncated"] === 'boolean')) return false
  if (!(isOptionDataStatus(value["status"]))) return false
  return true
}

export function isOptionIvHistoryRequest(value: unknown): value is OptionIvHistoryRequest {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "days")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (value["days"] !== undefined && !((typeof value["days"] === 'number' && Number.isFinite(value["days"]) && Number.isInteger(value["days"]) && value["days"] >= 1))) return false
  return true
}

export function isOptionIvHistoryRow(value: unknown): value is OptionIvHistoryRow {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "day" || key === "atmIv" || key === "frontIv" || key === "riskReversal25d" || key === "indexSpreadRatio")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!Object.hasOwn(value, "day")) return false
  if (!Object.hasOwn(value, "atmIv")) return false
  if (!Object.hasOwn(value, "frontIv")) return false
  if (!Object.hasOwn(value, "riskReversal25d")) return false
  if (!Object.hasOwn(value, "indexSpreadRatio")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (!((typeof value["day"] === 'string' && PATTERN_0.test(value["day"])))) return false
  if (!(((typeof value["atmIv"] === 'number' && Number.isFinite(value["atmIv"])) || value["atmIv"] === null))) return false
  if (!(((typeof value["frontIv"] === 'number' && Number.isFinite(value["frontIv"])) || value["frontIv"] === null))) return false
  if (!(((typeof value["riskReversal25d"] === 'number' && Number.isFinite(value["riskReversal25d"])) || value["riskReversal25d"] === null))) return false
  if (!((typeof value["indexSpreadRatio"] === 'number' && Number.isFinite(value["indexSpreadRatio"]) && value["indexSpreadRatio"] >= 0))) return false
  return true
}

export function isOptionIvHistoryData(value: unknown): value is OptionIvHistoryData {
  if (!isRecord(value)) return false
  if (!Object.keys(value).every((key) => key === "underlying" || key === "rows" || key === "truncated" || key === "status")) return false
  if (!Object.hasOwn(value, "underlying")) return false
  if (!Object.hasOwn(value, "rows")) return false
  if (!Object.hasOwn(value, "truncated")) return false
  if (!Object.hasOwn(value, "status")) return false
  if (!((typeof value["underlying"] === 'string' && value["underlying"].length >= 1))) return false
  if (!((Array.isArray(value["rows"]) && value["rows"].every((item) => isOptionIvHistoryRow(item))))) return false
  if (!(typeof value["truncated"] === 'boolean')) return false
  if (!(isOptionDataStatus(value["status"]))) return false
  return true
}