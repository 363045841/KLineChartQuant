/**
 * KLineChartError — shared error taxonomy for `@klinechart-quant/*`.
 *
 * API audit BLOCKER-005 reported 53/54 throws were plain `Error`, 1
 * `RangeError`, and 2 one-off custom classes with no shared base. This
 * file is the harmonisation point: every recoverable failure across all
 * five publishable packages should be a `KLineChartError` carrying a
 * stable `code` from {@link KLineChartErrorCode}.
 *
 * Design:
 *   - Extends `Error` directly (no abstract layer) so it Just Works under
 *     V8 stack traces, async/await, and `Error.captureStackTrace`.
 *   - `code` is a string enum (not a literal union) so end-user code can
 *     branch on it without importing the enum object.
 *   - `cause` mirrors the ES2022 `Error.cause` field so wrapping a lower-
 *     level failure preserves the chain.
 *   - `instanceof KLineChartError` works across the package boundary
 *     because every publishable package imports this same module.
 *
 * Migration policy: each existing `throw new Error('msg')` becomes
 * `throw new KLineChartError('CODE', 'msg', { cause? })`. We do NOT rename
 * `RangeError` throws or browser/Node built-in errors raised by lower
 * layers — those keep their native type but downstream catch blocks
 * `instanceof KLineChartError` distinguish "expected/recoverable" from
 * "platform/unexpected".
 */

/**
 * Stable error code surface. New codes append-only — never remove or
 * renumber. Downstream code branches on these strings.
 *
 * Naming convention: SCREAMING_SNAKE_CASE, domain-prefixed where useful
 * (`SCALE_`, `FOOTPRINT_`, etc.) to disambiguate similar shapes across
 * controllers.
 */
export type KLineChartErrorCode =
  // generic
  | 'INVALID_PARAM'
  | 'INVALID_STATE'
  | 'DISPOSED'
  | 'NOT_REGISTERED'
  // Agent facade and canonical tool boundary
  | 'INVALID_ARGUMENTS'
  | 'OUT_OF_RANGE'
  | 'NO_DATA'
  | 'INDICATOR_NOT_FOUND'
  | 'INDICATOR_INSTANCE_NOT_FOUND'
  | 'TARGET_ROW_OUT_OF_RANGE'
  | 'DATA_REVISION_CHANGED'
  | 'INDICATOR_OUTPUT_UNREADABLE'
  | 'INDICATOR_COMPUTE_FAILED'
  // comparison commands (UI 与 Agent 共用的对比写原语)
  | 'COMPARISON_DUPLICATE'
  // scale (TimeScale / PriceScale construction + setters)
  | 'SCALE_RANGE_INVALID'
  | 'SCALE_HEIGHT_INVALID'
  | 'SCALE_LOG_REQUIRES_POSITIVE'
  | 'SCALE_BAR_WIDTH_INVALID'
  // footprint
  | 'FOOTPRINT_RATIO_INVALID'
  // anchoredVwap
  | 'AVWAP_ANCHOR_OUT_OF_RANGE'
  // indicators (shared — every indicator validates inputs the same way)
  | 'INDICATOR_INVALID_PARAM'
  // 已移除的 orderBookHeatmap；错误码保留以兼容已发布的码表
  | 'HEATMAP_CONFIG_INVALID'
  // mtfOverlay (alignToBaseIndex + resampleBars + createMtfController)
  | 'MTF_CONFIG_INVALID'
  // alternative chart types (renko / rangeBars / pointAndFigure)
  | 'CHART_TYPE_CONFIG_INVALID'
  // replay controller
  | 'REPLAY_CONFIG_INVALID'
  // alerts
  | 'ALERT_LIMIT_REACHED'
  | 'ALERT_NOT_FOUND'
  | 'ALERT_INVALID_CONDITION'
  | 'ALERT_INVALID_POLICY'
  // scene / chart-controller / framework adapter wiring
  | 'CONTROLLER_CONFIG_INVALID'
  // 数据源端点未返回任何响应（连接失败或超时），与上游业务离线分离
  | 'CONNECTOR_UNREACHABLE'
  // data-fetcher (gotdx / baostock / tradingview)
  | 'FETCH_FAILED'
  // 数据源明确不支持请求能力，可由行情流转层处理
  | 'UNSUPPORTED_CAPABILITY'
  // 数据源明确不存在请求品种，可由行情流转层处理
  | 'INSTRUMENT_NOT_FOUND'
  // fetch aborted via AbortSignal (cancelation, not a failure)
  | 'FETCH_ABORTED'
  // depth/SSE source
  | 'DEPTH_SOURCE_ERROR'
  // serialization
  | 'SCHEMA_VERSION_MISMATCH'
  | 'INVALID_JSON'
  | 'NOT_OBJECT'
  | 'INVALID_TIMESTAMP'
  | 'MISSING_CONTROLLERS'
  // drawing document
  | 'DRAWING_UNKNOWN_PANE'
  | 'DRAWING_NOT_FOUND'
  | 'DRAWING_LOCKED'
  | 'DRAWING_INVALID_ANCHOR_COUNT'
  | 'DRAWING_ANCHOR_NOT_FOUND'
  | 'DRAWING_ANCHOR_DATE_OUT_OF_RANGE'
  | 'DRAWING_ANCHOR_DATE_NOT_TRADING'
  | 'DRAWING_ANCHOR_DATE_UNAVAILABLE'
  | 'DRAWING_INVALID_ANCHOR'
  // market data
  | 'INVALID_TRADING_DATE'
  // comparison
  | 'COMPARISON_NOT_FOUND'
  // persistence (IndexedDB / LocalStorage primitives)
  | 'PERSISTENCE_UNAVAILABLE'
  | 'PERSISTENCE_READ_FAILED'
  | 'PERSISTENCE_WRITE_FAILED'
  | 'PERSISTENCE_CORRUPT'
  | 'PERSISTENCE_BLOCKED'
  | 'PERSISTENCE_CLOSED'
  | 'PERSISTENCE_VERSION_MISMATCH'

/** Agent 运行时错误码与领域错误码共享同一注册层，对外失败视图只使用这一套码。 */
export const AGENT_RUNTIME_ERROR_CODES = Object.freeze({
  ABORTED: 'ABORTED',
  DEADLINE_EXCEEDED: 'DEADLINE_EXCEEDED',
  DUPLICATE_REQUEST: 'DUPLICATE_REQUEST',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  INVALID_PAYLOAD: 'INVALID_PAYLOAD',
  INVALID_PROTOCOL: 'INVALID_PROTOCOL',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  PROVIDER_ERROR: 'PROVIDER_ERROR',
  PROVIDER_AUTHENTICATION: 'PROVIDER_AUTHENTICATION',
  PROVIDER_PERMISSION: 'PROVIDER_PERMISSION',
  PROVIDER_MODEL_NOT_FOUND: 'PROVIDER_MODEL_NOT_FOUND',
  PROVIDER_RATE_LIMITED: 'PROVIDER_RATE_LIMITED',
  PROVIDER_UNAVAILABLE: 'PROVIDER_UNAVAILABLE',
  PROVIDER_TIMEOUT: 'PROVIDER_TIMEOUT',
  PROVIDER_MALFORMED_RESPONSE: 'PROVIDER_MALFORMED_RESPONSE',
  PROVIDER_NOT_CONFIGURED: 'PROVIDER_NOT_CONFIGURED',
  RUN_ACTIVE: 'RUN_ACTIVE',
  RUN_INTERRUPTED: 'RUN_INTERRUPTED',
  RUN_NOT_ACTIVE: 'RUN_NOT_ACTIVE',
  SESSION_CORRUPT: 'SESSION_CORRUPT',
  SESSION_LOCKED: 'SESSION_LOCKED',
  SESSION_NOT_FOUND: 'SESSION_NOT_FOUND',
  SESSION_SCHEMA_UNSUPPORTED: 'SESSION_SCHEMA_UNSUPPORTED',
  TARGET_LOST: 'TARGET_LOST',
  TARGET_MISMATCH: 'TARGET_MISMATCH',
  TOOL_ERROR: 'TOOL_ERROR',
  TOOL_NOT_ALLOWED: 'TOOL_NOT_ALLOWED',
  PROVIDER_QUOTA_EXCEEDED: 'PROVIDER_QUOTA_EXCEEDED',
} as const)

export type AgentRuntimeErrorCode =
  (typeof AGENT_RUNTIME_ERROR_CODES)[keyof typeof AGENT_RUNTIME_ERROR_CODES]

const AGENT_RUNTIME_ERROR_CODE_SET: ReadonlySet<string> = new Set(
  Object.values(AGENT_RUNTIME_ERROR_CODES),
)

/** 判定任意错误码是否属于 Agent 运行时错误码集合。 */
export function isAgentRuntimeErrorCode(value: unknown): value is AgentRuntimeErrorCode {
  return typeof value === 'string' && AGENT_RUNTIME_ERROR_CODE_SET.has(value)
}

/** 工具执行边界专有的失败码；与领域/运行时错误码同表管理。 */
export const AGENT_TOOL_ERROR_CODES = Object.freeze({
  PLAN_MODE_READ_ONLY: 'PLAN_MODE_READ_ONLY',
} as const)

export type AgentToolErrorCode =
  (typeof AGENT_TOOL_ERROR_CODES)[keyof typeof AGENT_TOOL_ERROR_CODES]

const AGENT_TOOL_ERROR_CODE_SET: ReadonlySet<string> = new Set(
  Object.values(AGENT_TOOL_ERROR_CODES),
)

/** 判定任意错误码是否属于工具边界专有失败码。 */
export function isAgentToolErrorCode(value: unknown): value is AgentToolErrorCode {
  return typeof value === 'string' && AGENT_TOOL_ERROR_CODE_SET.has(value)
}

/** 工具失败视图可携带的稳定协议码：领域、运行时与工具边界错误码的并集。 */
export type AgentErrorViewCode = KLineChartErrorCode | AgentRuntimeErrorCode | AgentToolErrorCode

export interface KLineChartErrorOptions {
  /** Lower-level error this wraps (preserved as the standard `.cause`). */
  cause?: unknown
  /** 供上层将领域失败转换为可操作反馈的非敏感上下文；必须可序列化。 */
  details?: ErrorDetails
}

/** 可序列化的错误细节值；它会原样进入 Agent 的失败信封。 */
type ErrorDetailValue =
  string | number | boolean | null | ErrorDetailValue[] | { [key: string]: ErrorDetailValue }

/** 错误细节的键值集合。 */
export type ErrorDetails = { [key: string]: ErrorDetailValue }

/**
 * Base error for everything thrown by `@klinechart-quant/*` that's
 * expected as part of the API contract.
 *
 * Always pass a `code` from {@link KLineChartErrorCode}; the message is
 * the human-readable explanation.
 */
export class KLineChartError extends Error {
  readonly code: KLineChartErrorCode
  readonly details?: ErrorDetails
  // 显式声明下层错误引用，ES2022 标准 Error.cause 的稳定访问入口
  // declare 仅作类型声明，避免 useDefineForClassFields 把 cause 覆盖为 undefined
  declare readonly cause?: unknown

  constructor(code: KLineChartErrorCode, message: string, opts?: KLineChartErrorOptions) {
    // Forward `cause` via the ES2022 Error options bag when available.
    if (opts?.cause !== undefined) {
      super(message, { cause: opts.cause })
    } else {
      super(message)
    }
    this.code = code
    this.details = opts?.details
    // `name` defaults to the constructor name in V8; pinning it makes
    // serialized errors (e.g. via JSON.stringify) carry the type tag.
    this.name = 'KLineChartError'
    // Capture stack at the throw site, not inside the constructor.
    // V8-specific but harmless elsewhere.
    if (
      typeof (Error as unknown as { captureStackTrace?: unknown }).captureStackTrace === 'function'
    ) {
      ;(
        Error as unknown as {
          captureStackTrace: (e: Error, c: unknown) => void
        }
      ).captureStackTrace(this, KLineChartError)
    }
  }
}

/**
 * Convenience type-guard that doubles as a `code`-narrower:
 *
 *   try { ... } catch (e) {
 *     if (isKLineChartError(e, 'DISPOSED')) {
 *       // e.code is narrowed to 'DISPOSED'
 *     }
 *   }
 */
export function isKLineChartError(value: unknown): value is KLineChartError
export function isKLineChartError<C extends KLineChartErrorCode>(
  value: unknown,
  code: C,
): value is KLineChartError & { code: C }
export function isKLineChartError(value: unknown, code?: KLineChartErrorCode): boolean {
  if (!(value instanceof KLineChartError)) return false
  return code === undefined || value.code === code
}

// 数据获取错误码具名常量，供协议与流转层引用，避免散落字符串字面量。
// 用 as const satisfies 而非类型注解，保留字面量类型以支持 error.code 的收窄比较。
export const ERROR_CODES = {
  CONNECTOR_UNREACHABLE: 'CONNECTOR_UNREACHABLE',
  FETCH_FAILED: 'FETCH_FAILED',
  FETCH_ABORTED: 'FETCH_ABORTED',
  UNSUPPORTED_CAPABILITY: 'UNSUPPORTED_CAPABILITY',
  INSTRUMENT_NOT_FOUND: 'INSTRUMENT_NOT_FOUND',
} as const satisfies Readonly<Record<FetchErrorCodeName, KLineChartErrorCode>>

// ERROR_CODES 的键名集合，保证键与值一一对应。
type FetchErrorCodeName =
  | 'CONNECTOR_UNREACHABLE'
  | 'FETCH_FAILED'
  | 'FETCH_ABORTED'
  | 'UNSUPPORTED_CAPABILITY'
  | 'INSTRUMENT_NOT_FOUND'

// 行情查询错误码：日期类失败由调用方直接纠正。
export const MARKET_QUERY_ERROR_CODES = Object.freeze({
  INVALID_TRADING_DATE: 'INVALID_TRADING_DATE',
} as const satisfies Readonly<Record<'INVALID_TRADING_DATE', KLineChartErrorCode>>)

// 通用错误码具名常量：生命周期与入参类错误，供各模块统一引用，避免散落字符串字面量。
export const GENERIC_ERROR_CODES = {
  INVALID_PARAM: 'INVALID_PARAM',
  INVALID_ARGUMENTS: 'INVALID_ARGUMENTS',
  INVALID_STATE: 'INVALID_STATE',
  DISPOSED: 'DISPOSED',
  NOT_REGISTERED: 'NOT_REGISTERED',
} as const satisfies Readonly<Record<GenericErrorCodeName, KLineChartErrorCode>>

// GENERIC_ERROR_CODES 的键名集合，保证键与值一一对应。
type GenericErrorCodeName =
  'INVALID_PARAM' | 'INVALID_ARGUMENTS' | 'INVALID_STATE' | 'DISPOSED' | 'NOT_REGISTERED'

// 对比写原语错误码，供 Agent 工具层返回可据以自纠正的失败原因。
export const COMPARISON_ERROR_CODES = Object.freeze({
  DUPLICATE: 'COMPARISON_DUPLICATE',
  NOT_FOUND: 'COMPARISON_NOT_FOUND',
  INSTRUMENT_NOT_FOUND: ERROR_CODES.INSTRUMENT_NOT_FOUND,
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>)

/** Agent facade errors. Values are append-only public protocol identifiers. */
export const CHART_AGENT_ERROR_CODES = Object.freeze({
  OUT_OF_RANGE: 'OUT_OF_RANGE',
  NO_DATA: 'NO_DATA',
  INDICATOR_NOT_FOUND: 'INDICATOR_NOT_FOUND',
  INSTANCE_NOT_FOUND: 'INDICATOR_INSTANCE_NOT_FOUND',
  TARGET_ROW_OUT_OF_RANGE: 'TARGET_ROW_OUT_OF_RANGE',
  DATA_REVISION_CHANGED: 'DATA_REVISION_CHANGED',
  /** 指标输出不是可读序列；调用方应改用其他读取方式或修正脚本。 */
  UNREADABLE_SERIES: 'INDICATOR_OUTPUT_UNREADABLE',
  /** 指标计算本身失败；结果里带有脚本或计算器给出的原因。 */
  COMPUTE_FAILED: 'INDICATOR_COMPUTE_FAILED',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>)

// 持久化错误码：公共层用同一组码区分“没有数据、读坏了、写失败、被阻塞、已释放”。
export const PERSISTENCE_ERROR_CODES = Object.freeze({
  UNAVAILABLE: 'PERSISTENCE_UNAVAILABLE',
  READ_FAILED: 'PERSISTENCE_READ_FAILED',
  WRITE_FAILED: 'PERSISTENCE_WRITE_FAILED',
  CORRUPT: 'PERSISTENCE_CORRUPT',
  BLOCKED: 'PERSISTENCE_BLOCKED',
  CLOSED: 'PERSISTENCE_CLOSED',
  VERSION_MISMATCH: 'PERSISTENCE_VERSION_MISMATCH',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>)

// 绘图文档错误码，供交互层和 Agent 工具层识别可修正的输入失败。
// DRAWING_ANCHOR_DATE_* 三个码按 append-only 保留在公共协议里，但已无生产者：
// 交易日锚点在命令入口解析，失败以 ToolInputValidationError 返回。
export const DRAWING_ERROR_CODES = Object.freeze({
  UNKNOWN_PANE: 'DRAWING_UNKNOWN_PANE',
  NOT_FOUND: 'DRAWING_NOT_FOUND',
  LOCKED: 'DRAWING_LOCKED',
  INVALID_ANCHOR_COUNT: 'DRAWING_INVALID_ANCHOR_COUNT',
  ANCHOR_NOT_FOUND: 'DRAWING_ANCHOR_NOT_FOUND',
  INVALID_ANCHOR: 'DRAWING_INVALID_ANCHOR',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>)

// Agent 指标序列读取错误码，供读取链路引用，避免散落字符串字面量。
export const INDICATOR_SERIES_ERROR_CODES = Object.freeze({
  NO_DATA: CHART_AGENT_ERROR_CODES.NO_DATA,
  INDICATOR_NOT_REGISTERED: CHART_AGENT_ERROR_CODES.INDICATOR_NOT_FOUND,
  COMPUTE_FAILED: CHART_AGENT_ERROR_CODES.COMPUTE_FAILED,
  UNREADABLE_SERIES: CHART_AGENT_ERROR_CODES.UNREADABLE_SERIES,
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>)

/** 便捷构造器：按错误码抛出统一错误。 */
export function createMarketDataError(
  code: KLineChartErrorCode,
  message: string,
  opts?: KLineChartErrorOptions,
): KLineChartError {
  return new KLineChartError(code, message, opts)
}

/** 便捷构造器：品种缺失交易时段。 */
export function createMissingSessionError(source: string, instrumentId: string): KLineChartError {
  return createMarketDataError(
    ERROR_CODES.UNSUPPORTED_CAPABILITY,
    `[${source}] marketModelId is required for instrument ${instrumentId}`,
  )
}

/** Controller 挂载配置错误码；追加定义以保持现有错误码表稳定。 */
export const CONTROLLER_ERROR_CODES = Object.freeze({
  CONFIG_INVALID: 'CONTROLLER_CONFIG_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>)

// ── 领域族错误码具名常量 ──

// scale（TimeScale / PriceScale 构造与 setter）；供 scale/ 引用。
export const SCALE_ERROR_CODES = {
  RANGE_INVALID: 'SCALE_RANGE_INVALID',
  HEIGHT_INVALID: 'SCALE_HEIGHT_INVALID',
  LOG_REQUIRES_POSITIVE: 'SCALE_LOG_REQUIRES_POSITIVE',
  BAR_WIDTH_INVALID: 'SCALE_BAR_WIDTH_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// footprint（成交分布）；供 footprint 计算引用。
export const FOOTPRINT_ERROR_CODES = {
  RATIO_INVALID: 'FOOTPRINT_RATIO_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// anchoredVwap（锚定 VWAP）；供 anchoredVwap 引用。
export const AVWAP_ERROR_CODES = {
  ANCHOR_OUT_OF_RANGE: 'AVWAP_ANCHOR_OUT_OF_RANGE',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// orderBookHeatmap（盘口热力图）已移除；保留错误码常量以兼容已发布的码表。
export const HEATMAP_ERROR_CODES = {
  CONFIG_INVALID: 'HEATMAP_CONFIG_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// mtfOverlay（多周期叠加）；供 mtfOverlay 引用。
export const MTF_ERROR_CODES = {
  CONFIG_INVALID: 'MTF_CONFIG_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// alternative chart types（renko / rangeBars / pointAndFigure）；保留给宿主扩展柱型。
export const CHART_TYPE_ERROR_CODES = {
  CONFIG_INVALID: 'CHART_TYPE_CONFIG_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// replay controller（回放）；保留给宿主实现回放。
export const REPLAY_ERROR_CODES = {
  CONFIG_INVALID: 'REPLAY_CONFIG_INVALID',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>

// alerts（警报）：规则数量、非法条件与非法策略。
export const ALERT_ERROR_CODES = {
  LIMIT_REACHED: 'ALERT_LIMIT_REACHED',
  NOT_FOUND: 'ALERT_NOT_FOUND',
  INVALID_CONDITION: 'ALERT_INVALID_CONDITION',
  INVALID_POLICY: 'ALERT_INVALID_POLICY',
} as const satisfies Readonly<Record<string, KLineChartErrorCode>>
