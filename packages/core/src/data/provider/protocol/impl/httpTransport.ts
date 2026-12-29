/**
 * 协议的 HTTP 实现：组装请求 URL、校验 envelope、映射后端错误。
 *
 * 只实现协议约定的 HTTP 语义；`fetch` 与地址都由宿主的 Provider 装配注入。
 */

import type { ErrorDetails, KLineChartErrorCode } from '@/errors.js'
import { ERROR_CODES, GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type {
  MarketDataTransport,
  ProtocolBarRequest,
  ProtocolBarSeries,
  ProtocolErrorCode,
  ProtocolFootprintData,
  ProtocolFootprintRequest,
  ProtocolInstrumentSearchRequest,
  ProtocolInstrumentSearchResult,
  ProtocolSourceProbe,
  ProtocolTimeShareRangeRequest,
  ProtocolTimeShareRangeSeries,
  ProtocolTimeShareRequest,
  ProtocolTimeShareSeries,
  ProtocolTradingCalendar,
  ProtocolTradingCalendarRequest,
} from '../types.js'
import { SOURCE_REJECTION_CODES, V2_ENDPOINTS } from '../types.js'
import {
  isBarsData,
  isBarsRequest,
  isErrorEnvelope,
  isFootprintData,
  isFootprintRequest,
  isInstrumentSearchData,
  isInstrumentSearchRequest,
  isProbeData,
  isSuccessEnvelope,
  isTimeShareSeries,
  isTimeShareRangeData,
  isTimeShareRangeRequest,
  isTimeShareRequest,
  isTradingCalendarData,
  isTradingCalendarRequest,
} from '../generated.js'

export { DEFAULT_V1_BASE_URL } from '../../impl/sourceRegistry.js'

// 统一 JSON 请求头；wire 层共用，不重复声明。
const JSON_HEADERS = { 'Content-Type': 'application/json' } as const

// 调用方预算头；服务端只会取更小值，不会放大。
const BUDGET_HEADER = 'X-Request-Timeout-Ms'
// 单次请求预算，与 Connector 的交互/范围档位保持一致。
const INTERACTIVE_BUDGET_MS = 10_000
const RANGE_BUDGET_MS = 90_000

/** 数据源地址；支持静态字符串或在请求时求值。 */
export type ProtocolBaseUrl = string | (() => string)

export interface HttpTransportOptions {
  /** 数据源生效地址；由 Provider 装配提供，不做默认回退。 */
  readonly baseUrl: ProtocolBaseUrl
  /** 宿主 fetch；由 Provider 装配提供，不做全局回退。 */
  readonly fetchImpl: typeof fetch
  /** 错误信息前缀；默认取协议名，宿主可传数据源 id。 */
  readonly sourceLabel?: string
}

/** 后端拒绝码到统一错误码的映射；未声明的一律视为取数失败。 */
function mapServerErrorCode(code: ProtocolErrorCode): KLineChartErrorCode {
  return (SOURCE_REJECTION_CODES as readonly ProtocolErrorCode[]).includes(code)
    ? (code as KLineChartErrorCode)
    : ERROR_CODES.FETCH_FAILED
}

/** 把 fetch 原始异常（TypeError、AbortError 等）转为协议错误。 */
function toFetchError(
  cause: unknown,
  label: string,
  timedOut: boolean,
  budgetMs: number,
): KLineChartError {
  if (timedOut) {
    return new KLineChartError(
      ERROR_CODES.FETCH_FAILED,
      `[${label}] request timed out after ${budgetMs}ms`,
      { cause },
    )
  }
  const aborted = cause instanceof Error && cause.name === 'AbortError'
  const detail = cause instanceof Error ? cause.message : String(cause)
  return new KLineChartError(
    aborted ? ERROR_CODES.FETCH_ABORTED : ERROR_CODES.FETCH_FAILED,
    aborted ? `[${label}] request aborted` : `[${label}] network error: ${detail}`,
    { cause },
  )
}

/** 原生网络异常只允许传输层重试一次；超时、取消与 HTTP 错误都不重试。 */
function isTransientNetworkError(cause: unknown): boolean {
  return cause instanceof TypeError
}

/** 在剩余预算内等待；预算或调用方取消时立即结束。 */
function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(signal.reason)
      return
    }
    let timer: ReturnType<typeof setTimeout>
    const onAbort = (): void => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal.addEventListener('abort', onAbort, { once: true })
  })
}

/** 请求发出前校验 DTO 形状；规则来自 Schema 生成的守卫。 */
function assertRequest<T>(
  guard: (value: unknown) => value is T,
  request: T,
  label: string,
  endpoint: string,
): void {
  if (!guard(request)) {
    throw new KLineChartError(
      GENERIC_ERROR_CODES.INVALID_PARAM,
      `[${label}] invalid ${endpoint} request`,
    )
  }
}

/**
 * 请求指定 endpoint，并统一处理成功与失败 envelope。
 *
 * 一次请求只有一个预算：超时、传输层重试与等待都从同一份预算里扣。
 * 重试只发生在 fetch 抛出原生网络异常时（最多一次），HTTP 错误与超时不重试。
 *
 * @param baseUrl - 数据源地址
 * @param path - 接口路径
 * @param init - fetch 初始化参数
 * @param fetchImpl - 宿主 fetch
 * @param label - 错误信息前缀
 * @param budgetMs - 本次请求的总预算（毫秒）
 * @param guard - 响应 data 的 Schema 生成守卫
 * @returns envelope 中通过协议校验的 data
 */
async function request<T>(
  baseUrl: string,
  path: string,
  init: RequestInit,
  fetchImpl: typeof fetch,
  label: string,
  budgetMs: number,
  guard: (value: unknown) => value is T,
): Promise<T> {
  const deadline = Date.now() + budgetMs
  let res: Response | undefined
  let lastError: unknown
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now()
    if (remaining <= 0) {
      break
    }
    const timeout = AbortSignal.timeout(remaining)
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout
    const headers = new Headers(init.headers)
    headers.set(BUDGET_HEADER, String(remaining))
    try {
      res = await fetchImpl(`${baseUrl}${path}`, { ...init, signal, headers })
      break
    } catch (cause) {
      lastError = cause
      const timedOut = timeout.aborted && !init.signal?.aborted
      if (attempt === 1 || timedOut || init.signal?.aborted || !isTransientNetworkError(cause)) {
        throw toFetchError(cause, label, timedOut, budgetMs)
      }
      try {
        await wait(50 + Math.random() * 100, signal)
      } catch {
        throw toFetchError(cause, label, false, budgetMs)
      }
    }
  }
  if (!res) {
    throw toFetchError(lastError, label, false, budgetMs)
  }

  let body: unknown
  try {
    body = await res.json()
  } catch (cause) {
    if (init.signal?.aborted || (cause instanceof Error && cause.name === 'AbortError')) {
      throw toFetchError(init.signal?.aborted ? init.signal.reason : cause, label, false, budgetMs)
    }
    const message = res.ok
      ? `[${label}] invalid v2 response envelope`
      : `[${label}] v2 request failed: ${res.status} ${res.statusText}`
    throw new KLineChartError(ERROR_CODES.FETCH_FAILED, message, { cause })
  }
  const envelope = body !== null && typeof body === 'object' ? body : undefined

  if (!res.ok) {
    const responseError = isErrorEnvelope(envelope) ? envelope.error : undefined
    const message =
      responseError !== undefined
        ? responseError.message
        : `[${label}] v2 request failed: ${res.status} ${res.statusText}`
    const details: ErrorDetails = {}
    if (responseError?.retryable !== undefined) {
      details.retryable = responseError.retryable
    }
    if (responseError?.retryAfterMs !== undefined) {
      details.retryAfterMs = responseError.retryAfterMs
    }
    throw new KLineChartError(
      responseError !== undefined
        ? mapServerErrorCode(responseError.code)
        : ERROR_CODES.FETCH_FAILED,
      message,
      Object.keys(details).length > 0 ? { details } : undefined,
    )
  }

  if (!isSuccessEnvelope(envelope)) {
    throw new KLineChartError(ERROR_CODES.FETCH_FAILED, `[${label}] invalid v2 response envelope`)
  }

  if (!guard(envelope.data)) {
    throw new KLineChartError(ERROR_CODES.FETCH_FAILED, `[${label}] invalid v2 response data`)
  }
  return envelope.data
}

/**
 * 创建协议 HTTP 传输。
 *
 * @param options - 地址、宿主 fetch 与错误前缀
 * @returns 协议传输实现
 */
export function createHttpMarketDataTransport(options: HttpTransportOptions): MarketDataTransport {
  const { fetchImpl } = options
  const label = options.sourceLabel ?? 'v1'
  const baseUrl = (): string => {
    const url = options.baseUrl
    return typeof url === 'function' ? url() : url
  }

  return {
    /** 足迹区间查询；与 K 线共享同一份 envelope 与错误处理。 */
    async fetchFootprintRange(req: ProtocolFootprintRequest, signal) {
      assertRequest(isFootprintRequest, req, label, 'footprint/range')
      return request<ProtocolFootprintData>(
        baseUrl(),
        V2_ENDPOINTS.footprintRange,
        { method: 'POST', headers: JSON_HEADERS, body: JSON.stringify(req), signal },
        fetchImpl,
        label,
        RANGE_BUDGET_MS,
        isFootprintData,
      )
    },
    async probe(sourceId, signal) {
      const path = `${V2_ENDPOINTS.sources}/${encodeURIComponent(sourceId)}/probe`
      return request<ProtocolSourceProbe>(
        baseUrl(),
        path,
        { method: 'GET', signal },
        fetchImpl,
        label,
        INTERACTIVE_BUDGET_MS,
        isProbeData,
      )
    },

    async searchInstruments(req, signal) {
      assertRequest(isInstrumentSearchRequest, req, label, 'instruments/search')
      const body = JSON.stringify({
        sourceId: req.sourceId,
        keyword: req.keyword,
        limit: req.limit,
        ...(req.instrumentTypes === undefined ? {} : { instrumentTypes: req.instrumentTypes }),
      })
      return request<ProtocolInstrumentSearchResult>(
        baseUrl(),
        V2_ENDPOINTS.instrumentsSearch,
        { method: 'POST', headers: JSON_HEADERS, body, signal },
        fetchImpl,
        label,
        INTERACTIVE_BUDGET_MS,
        isInstrumentSearchData,
      )
    },

    async fetchBars(req, signal) {
      assertRequest(isBarsRequest, req, label, 'bars')
      const body = JSON.stringify({
        sourceId: req.sourceId,
        instrumentId: req.instrumentId,
        ...(req.providerRef === undefined ? {} : { providerRef: req.providerRef }),
        period: req.period,
        adjustment: req.adjustment,
        aggregation: req.aggregation,
        limit: req.limit,
        ...(req.beforeTimestamp === undefined ? {} : { beforeTimestamp: req.beforeTimestamp }),
      })
      return request<ProtocolBarSeries>(
        baseUrl(),
        V2_ENDPOINTS.bars,
        { method: 'POST', headers: JSON_HEADERS, body, signal },
        fetchImpl,
        label,
        INTERACTIVE_BUDGET_MS,
        isBarsData,
      )
    },

    async fetchTradingCalendar(req: ProtocolTradingCalendarRequest, signal) {
      assertRequest(isTradingCalendarRequest, req, label, 'trading-calendar')
      return request<ProtocolTradingCalendar>(
        baseUrl(),
        V2_ENDPOINTS.tradingCalendar,
        {
          method: 'POST',
          headers: JSON_HEADERS,
          body: JSON.stringify(req),
          signal,
        },
        fetchImpl,
        label,
        INTERACTIVE_BUDGET_MS,
        isTradingCalendarData,
      )
    },

    async fetchTimeShare(req, signal) {
      assertRequest(isTimeShareRequest, req, label, 'timeshare')
      const body = JSON.stringify({
        sourceId: req.sourceId,
        instrumentId: req.instrumentId,
        ...(req.providerRef === undefined ? {} : { providerRef: req.providerRef }),
        tradingDate: req.tradingDate,
      })
      return request<ProtocolTimeShareSeries>(
        baseUrl(),
        V2_ENDPOINTS.timeShare,
        { method: 'POST', headers: JSON_HEADERS, body, signal },
        fetchImpl,
        label,
        INTERACTIVE_BUDGET_MS,
        isTimeShareSeries,
      )
    },

    async fetchTimeShareRange(req: ProtocolTimeShareRangeRequest, signal) {
      assertRequest(isTimeShareRangeRequest, req, label, 'timeshare/range')
      const body = JSON.stringify({
        sourceId: req.sourceId,
        instrumentId: req.instrumentId,
        ...(req.providerRef === undefined ? {} : { providerRef: req.providerRef }),
        endTradingDate: req.endTradingDate,
        days: req.days,
      })
      return request<ProtocolTimeShareRangeSeries>(
        baseUrl(),
        V2_ENDPOINTS.timeShareRange,
        { method: 'POST', headers: JSON_HEADERS, body, signal },
        fetchImpl,
        label,
        RANGE_BUDGET_MS,
        isTimeShareRangeData,
      )
    },
  }
}
