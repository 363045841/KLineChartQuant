/**
 * Error recovery hints + diagnostic formatter.
 *
 * The companion to `errors.ts`: that file defines the contract
 * ({@link KLineChartError} + {@link KLineChartErrorCode}); this file
 * makes each thrown error *useful at the point of catch*.
 *
 * What hosts get:
 *
 *   - `getRecoveryHint(code)` — a 1–2 sentence "what to do next"
 *     keyed by error code. Suitable for displaying inline in a dev
 *     overlay, terminal log, or React error boundary.
 *   - `formatKLineChartError(err)` — multi-line diagnostic that
 *     combines the code, the original message, the recovery hint,
 *     and the cause chain (ES2022 `Error.cause`). The output is
 *     plain text — no ANSI, no Markdown — so it composes with
 *     whatever rendering layer the host chooses.
 *
 * Why this isn't in `errors.ts`: the recovery hints are user-facing
 * copy. Keeping them separate means the message taxonomy stays
 * focused (it's the contract), while the help text can evolve
 * without churning the contract file.
 *
 * Why hints are bundled (not lazy-loaded from a CDN, à la React):
 * @klinechart-quant ships to environments without network
 * (kiosk dashboards, isolated trading workstations, Electron apps).
 * The hint text adds ~2 KB; that's the cheapest possible "useful
 * error" we can ship.
 */

import type { AgentErrorViewCode, KLineChartError, KLineChartErrorCode } from './errors.js'
import { isAgentRuntimeErrorCode, isAgentToolErrorCode, isKLineChartError } from './errors.js'

// ---------------------------------------------------------------------------
// Recovery hints — keyed by KLineChartErrorCode
// ---------------------------------------------------------------------------

/**
 * Note for maintainers: every code in `KLineChartErrorCode` MUST have an
 * entry here. The "every code has a hint" test enforces this — adding a
 * code without a hint fails CI.
 */
const HINTS: Readonly<Record<KLineChartErrorCode, string>> = {
  // Generic
  INVALID_PARAM:
    'Check the argument values against the documented contract. If a finite number is expected, NaN / Infinity are rejected; if a positive value is expected, zero and negatives are rejected.',
  INVALID_STATE:
    'The operation is incompatible with the current controller state. Read the relevant state signal (e.g. `position`, `mode`) before retrying.',
  DISPOSED:
    'This controller was disposed and silently no-ops on further mutations. Create a new instance — disposal is one-way.',
  NOT_REGISTERED:
    'The id was not registered with this controller. Call register() / setData() / equivalent before the operation that needs it.',
  INVALID_ARGUMENTS:
    'Validate the Agent request against the published input contract and retry with finite numeric parameters and valid bounds.',
  OUT_OF_RANGE:
    'The requested time range does not overlap the active chart data. Read the current Agent context and choose a range inside dataRange.',
  NO_DATA: 'Load an active K-line series before reading Agent context or querying an indicator.',
  INDICATOR_NOT_FOUND:
    'Use an exact registered indicator name; if the name exists, make sure it exposes a calculator runtime.',
  INDICATOR_INSTANCE_NOT_FOUND:
    'The instanceId does not exist on this chart. Call indicators_list and use one of the returned instanceId values; never invent ids.',
  TARGET_ROW_OUT_OF_RANGE:
    'targetRow must be an existing chart row: 0 is the main chart, 1..n are the sub-pane rows returned by indicators_list.',
  DATA_REVISION_CHANGED:
    'Market data changed throughout the bounded query attempts. Retry from a fresh context snapshot when the active series stabilizes.',
  INDICATOR_OUTPUT_UNREADABLE:
    'This indicator produced no readable plot series. Add plot.* channels to the script so its values become readable, then retry.',
  INDICATOR_COMPUTE_FAILED:
    'The indicator calculation itself failed. Read the error message, fix the script or its inputs, and retry; do not recompute the values by hand.',

  // Comparison commands
  COMPARISON_DUPLICATE: 'Update the existing comparison by identity, or remove it first.',
  COMPARISON_NOT_FOUND: 'Call comparisons_list and retry with one of its identities.',

  // Scale (TimeScale + PriceScale)
  SCALE_RANGE_INVALID:
    'visibleMax must be >= visibleMin and both must be finite. Verify any computed range (e.g. autoFit) is well-formed before passing it in.',
  SCALE_HEIGHT_INVALID:
    'height must be > 0. After a host resize, re-check the container has a non-zero rect before updating the scale.',
  SCALE_LOG_REQUIRES_POSITIVE:
    "Log-mode price scales require strictly positive bounds. Either clamp the range to (0, +∞) or switch the scale's mode to 'linear' before assigning a range that includes <= 0.",
  SCALE_BAR_WIDTH_INVALID:
    'barWidth must be > 0. Zoom helpers should clamp the result above a floor (e.g. 0.5 px) before calling setBarWidth.',

  // Footprint
  FOOTPRINT_RATIO_INVALID:
    'Footprint imbalanceRatio must be a positive integer for diagonal volume comparison.',

  // Anchored VWAP
  AVWAP_ANCHOR_OUT_OF_RANGE:
    'anchorIndex must satisfy 0 <= idx < bars.length. Pass an empty bars[] to short-circuit if you have no data yet.',

  // Indicators (shared)
  INDICATOR_INVALID_PARAM:
    'Indicator input validation failed. Common causes: period < 2, sigma <= 0, offset outside [0, 1]. See the indicator function header for its exact ranges.',

  // Order Book Heatmap (shared across subsystems)
  HEATMAP_CONFIG_INVALID:
    'Order book heatmap config check failed. Most likely culprit: tickSize, snapshotIntervalMs, snapshotRingCapacity, or logColorRange bounds out of range. The error message names the failing field.',

  // MTF Overlay
  MTF_CONFIG_INVALID:
    'Multi-timeframe overlay config check failed. Likely targetIntervalMs <= 0, base/target interval mismatch, or a duplicate series id. The error message names the failing field.',

  // Alternative chart types
  CHART_TYPE_CONFIG_INVALID:
    'Alternative chart-type config check failed. Renko needs brickSize > 0 (or useATR.period >= 1); Range Bars needs range > 0; Point & Figure needs boxSize > 0 and reversal >= 1.',

  // Replay
  REPLAY_CONFIG_INVALID:
    'Replay config check failed. Range needs finite start/end with end >= start; speed must be a positive finite number (reverse playback is rejected in v1).',

  // Alerts
  ALERT_LIMIT_REACHED:
    'The alert cap is reached. Remove old alerts or raise the limit where the service is created.',
  ALERT_NOT_FOUND:
    'The alert id is unknown to this service. Read `alerts` or list() before mutating.',
  ALERT_INVALID_CONDITION:
    'An alert needs a non-empty name, a script definition and a message, plus at least one delivery channel.',
  ALERT_INVALID_POLICY:
    'Check frequency, cooldownMs and expiresAt: frequency must be a known value, cooldownMs a non-negative finite number, expiresAt a finite timestamp.',

  // Controller wiring
  CONTROLLER_CONFIG_INVALID:
    'Chart controller wiring is incomplete. Most often: container is null/undefined, opts is missing, or no ChartControllerFactory was registered via __setChartFactory before mount.',

  // Data-fetcher
  CONNECTOR_UNREACHABLE:
    'The connector endpoint did not answer at all (connection refused, DNS/TLS failure, or timeout). Start the connector or correct its address; upstream probe status is unrelated.',
  FETCH_FAILED:
    'A remote data-fetch failed. Check network connectivity, API endpoint, and authentication tokens. If using baostock/tradingview provider, verify the symbol and period are valid.',
  UNSUPPORTED_CAPABILITY:
    'The data source explicitly does not support this capability (period / adjustment / instrument type). If another enabled source declares support, the request may be routed there.',
  INSTRUMENT_NOT_FOUND:
    'The symbol was not found in the sources that were searched. Resolve it with instruments_query, and pass source when it lives in another source.',
  FETCH_ABORTED:
    'The data request was cancelled via AbortSignal — this is not a real failure. Retry the operation if the user actually expects the data.',
  DEPTH_SOURCE_ERROR:
    'The depth/SSE data source encountered an error. Verify the Go backend SSE endpoint is reachable and the symbol is valid. EventSource will auto-reconnect.',

  // Serialization
  SCHEMA_VERSION_MISMATCH:
    'The serialized state was produced by a different schema version. Migrate it via the schema-version converter, or re-export from the source session.',
  INVALID_JSON:
    'The state string was not valid JSON. If it came from a textarea, check for accidental BOM, smart quotes, or trailing commas.',
  NOT_OBJECT:
    'A SerializedChartState root must be a JSON object. Arrays and primitives are rejected.',
  INVALID_TIMESTAMP:
    'snapshotTakenAt must be an ISO 8601 string parseable by Date.parse. Format it via new Date().toISOString() on the producing side.',
  MISSING_CONTROLLERS:
    'A SerializedChartState requires a controllers object. If you intentionally have no controllers, pass an empty object {}.',

  // Drawing document
  DRAWING_UNKNOWN_PANE:
    'Use one of the pane rows reported by drawings_list before creating the drawing.',
  DRAWING_NOT_FOUND:
    'Drawings are addressed by the id returned from drawings_list; call it again before retrying.',
  DRAWING_LOCKED:
    'The drawing is locked. Update it with locked=false first, then retry the delete.',
  DRAWING_INVALID_ANCHOR_COUNT:
    'Provide exactly the number of anchors required by the selected drawing kind.',
  DRAWING_ANCHOR_NOT_FOUND:
    'The anchor timestamp is not a bar in the loaded chart data. Anchor to a timestamp that is already loaded.',
  DRAWING_ANCHOR_DATE_OUT_OF_RANGE:
    'The anchor trading date is outside the loaded data range. Use a date inside the loaded range.',
  DRAWING_ANCHOR_DATE_NOT_TRADING:
    'The anchor trading date has no bar in the loaded data (holiday, suspension, or a non-trading day). Pick a date that actually has a bar.',
  DRAWING_ANCHOR_DATE_UNAVAILABLE:
    'The loaded chart data cannot resolve a trading date. Load market data first, or anchor by timestamp.',
  DRAWING_INVALID_ANCHOR: 'Each drawing anchor requires a finite price and a valid timestamp.',

  // Market data
  INVALID_TRADING_DATE:
    'The requested trading date has no data for this instrument. Use the nearest earlier trading day reported in the error details, or omit tradingDate to let Core pick the latest trading day.',

  // Persistence
  PERSISTENCE_UNAVAILABLE:
    'IndexedDB is not available in this environment (SSR, private mode or a restricted iframe). Keep working in memory and surface the degraded state instead of retrying writes.',
  PERSISTENCE_READ_FAILED:
    'The record could not be read. Do not treat it as an empty value and do not overwrite it; report the failure and retry after the connection is restored.',
  PERSISTENCE_WRITE_FAILED:
    'The transaction did not commit. Check quota and connection state, keep the in-memory value, and retry instead of reporting a successful save.',
  PERSISTENCE_CORRUPT:
    'A record exists but does not match the expected shape. Keep it untouched for recovery or inspection instead of replacing it with defaults.',
  PERSISTENCE_BLOCKED:
    'Another tab still holds an old connection. Close the other tabs (or reload them) so the upgrade can proceed.',
  PERSISTENCE_CLOSED:
    'The store was disposed. Create a new store instance before reading or writing again.',
  PERSISTENCE_VERSION_MISMATCH:
    'The database was upgraded by a newer build. Reload the page so this tab uses the same schema version.',
}

/**
 * Returns the recovery hint for an error code. Always non-empty; if a new
 * code lands without an entry, the bundled test fails at CI.
 */
export function getRecoveryHint(code: KLineChartErrorCode): string {
  return HINTS[code]
}

// ---------------------------------------------------------------------------
// formatKLineChartError — dev-overlay-ready diagnostic
// ---------------------------------------------------------------------------

export interface FormatErrorOptions {
  /**
   * Include the recovery hint line. Default true. Set false when the
   * host renders the hint separately (e.g. a foldable section).
   */
  readonly includeHint?: boolean
  /**
   * Include the `.cause` chain (ES2022). Default true. When false the
   * output is single-error.
   */
  readonly includeCause?: boolean
  /**
   * Include the stack trace. Default false — stacks are noisy and most
   * dev overlays render them separately. Set true for log output.
   */
  readonly includeStack?: boolean
  /**
   * Indent prefix for cause-chain lines. Default `'  '` (two spaces).
   */
  readonly indent?: string
}

const DEFAULTS: Required<FormatErrorOptions> = {
  includeHint: true,
  includeCause: true,
  includeStack: false,
  indent: '  ',
}

/**
 * Format a KLineChartError (or any value caught in a try / catch) into
 * a plain-text multi-line diagnostic ready for a dev overlay, console,
 * or test failure message.
 *
 * Example output:
 *
 *   KLineChartError [SCALE_BAR_WIDTH_INVALID]
 *     createTimeScale: initialBarWidth must be > 0, got 0
 *     Hint: barWidth must be > 0. Zoom helpers should clamp the result above a floor (e.g. 0.5 px) before calling setBarWidth.
 *
 * For non-KLineChartError input the output is one line — the value's
 * own `toString()` or `String(value)`.
 */
export function formatKLineChartError(err: unknown, opts?: FormatErrorOptions): string {
  const cfg = { ...DEFAULTS, ...(opts ?? {}) }
  if (!isKLineChartError(err)) {
    // Pass-through for unknown errors so callers can use this
    // unconditionally and still get readable output.
    if (err instanceof Error) {
      const head = `${err.name}: ${err.message}`
      if (!cfg.includeStack || typeof err.stack !== 'string') return head
      return `${head}\n${err.stack}`
    }
    return String(err)
  }
  const lines: string[] = []
  lines.push(`KLineChartError [${err.code}]`)
  lines.push(`${cfg.indent}${err.message}`)
  if (cfg.includeHint) {
    lines.push(`${cfg.indent}Hint: ${getRecoveryHint(err.code)}`)
  }
  if (cfg.includeCause && hasCause(err)) {
    const cause = (err as KLineChartError & { cause?: unknown }).cause
    lines.push(`${cfg.indent}Caused by:`)
    const child = formatKLineChartError(cause, {
      ...cfg,
      indent: cfg.indent + cfg.indent,
    })
    // Indent every line of the child.
    for (const ln of child.split('\n')) {
      lines.push(`${cfg.indent}${ln}`)
    }
  }
  if (cfg.includeStack && typeof err.stack === 'string') {
    lines.push(`${cfg.indent}Stack:`)
    for (const ln of err.stack.split('\n')) {
      lines.push(`${cfg.indent}${cfg.indent}${ln}`)
    }
  }
  return lines.join('\n')
}

function hasCause(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false
  const cause = (err as { cause?: unknown }).cause
  return cause !== undefined && cause !== null
}

const KLINE_CHART_ERROR_CODE_SET: ReadonlySet<string> = new Set(Object.keys(HINTS))

/** 判定任意字符串是否属于 core 领域错误码表。 */
export function isKLineChartErrorCode(value: unknown): value is KLineChartErrorCode {
  return typeof value === 'string' && KLINE_CHART_ERROR_CODE_SET.has(value)
}

/** 判定任意字符串是否属于 AgentErrorView 的稳定协议码表。 */
export function isAgentErrorViewCode(value: unknown): value is AgentErrorViewCode {
  return (
    isKLineChartErrorCode(value) || isAgentRuntimeErrorCode(value) || isAgentToolErrorCode(value)
  )
}
