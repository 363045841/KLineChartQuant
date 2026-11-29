/**
 * HTTP 错误与核心错误码到状态码的唯一映射。
 *
 * 路由层只依赖这里：业务代码抛 `HttpError` 或 `KLineChartError`，
 * 状态码不散落在各 handler 里。
 */
import {
  ERROR_CODES,
  GENERIC_ERROR_CODES,
  INDICATOR_SERIES_ERROR_CODES,
  KLineChartError,
} from '@363045841yyt/klinechart-core/node'

/** 由路由直接决定状态的错误；code 与 details 原样进入响应体。 */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'HttpError'
  }
}

/** 核心错误码到 HTTP 状态的唯一映射；未列出的错误一律 500。 */
export function httpStatusOf(error: unknown): number {
  if (error instanceof HttpError) return error.status
  if (!(error instanceof KLineChartError)) return 500
  switch (error.code) {
    case GENERIC_ERROR_CODES.INVALID_PARAM:
      return 400
    case ERROR_CODES.INSTRUMENT_NOT_FOUND:
    case INDICATOR_SERIES_ERROR_CODES.NO_DATA:
    case INDICATOR_SERIES_ERROR_CODES.INDICATOR_NOT_REGISTERED:
      return 404
    case ERROR_CODES.UNSUPPORTED_CAPABILITY:
    case INDICATOR_SERIES_ERROR_CODES.COMPUTE_FAILED:
    case INDICATOR_SERIES_ERROR_CODES.UNREADABLE_SERIES:
      return 422
    case ERROR_CODES.FETCH_FAILED:
      return 502
    case ERROR_CODES.FETCH_ABORTED:
      return 503
    default:
      return 500
  }
}

/** 错误响应的稳定形状；未知异常不暴露内部类型。 */
export function errorBody(error: unknown): { error: string; message: string; details?: unknown } {
  if (error instanceof HttpError) {
    return {
      error: error.code,
      message: error.message,
      ...(error.details === undefined ? {} : { details: error.details }),
    }
  }
  const message = error instanceof Error ? error.message : String(error)
  if (error instanceof KLineChartError) {
    return {
      error: error.code,
      message,
      ...(error.details === undefined ? {} : { details: error.details }),
    }
  }
  return { error: 'internal', message }
}
