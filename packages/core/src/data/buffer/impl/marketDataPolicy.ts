/** 行情缓存取数策略：定义初始窗口大小、重试退避与可重试的错误范围。 */
import { ERROR_CODES, isKLineChartError } from '@/errors.js'

// ── Constants ──

const FETCH_MAX_RETRIES = 2 // 最大重试次数
export const FETCH_TOTAL_ATTEMPTS = FETCH_MAX_RETRIES + 1
const MEBIBYTE = 1024 * 1024
/** 每个图表实例默认允许的行情缓存上限。 */
export const DEFAULT_MARKET_DATA_CACHE_MAX_BYTES = 50 * MEBIBYTE
const MIN_MARKET_DATA_CACHE_MAX_MIB = 5
const MAX_MARKET_DATA_CACHE_MAX_MIB = 512
/** 初始加载和向左增量加载的统一页大小。 */
export const DEFAULT_BAR_PAGE_LIMIT = 500

// ── Helpers ──

/** 将用户设置的 MiB 上限规范为安全的缓存字节上限。 */
export function resolveMarketDataCacheMaxBytes(value: unknown): number {
  const fallback = DEFAULT_MARKET_DATA_CACHE_MAX_BYTES / MEBIBYTE
  const mib = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.round(
    Math.min(MAX_MARKET_DATA_CACHE_MAX_MIB, Math.max(MIN_MARKET_DATA_CACHE_MAX_MIB, mib)) *
      MEBIBYTE,
  )
}

// ── Retry backoff: 失败后等待约 1 秒 / 2 秒 ──

export function retryBackoffMs(attempt: number): number {
  return 1_000 * 2 ** Math.max(0, attempt - 1)
}

/**
 * 确定性拒绝不重试（不支持的能力、没有该品种），重试也不会改变结果；
 * 其余错误按瞬时故障处理，避免把传输层异常变成不可恢复。
 * @param error 取数链路抛出的错误
 * @returns 是否应再次请求
 */
export function isRetryableFetchError(error: unknown): boolean {
  if (!isKLineChartError(error)) return true
  return (
    error.code !== ERROR_CODES.UNSUPPORTED_CAPABILITY &&
    error.code !== ERROR_CODES.INSTRUMENT_NOT_FOUND
  )
}
