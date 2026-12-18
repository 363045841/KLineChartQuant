/**
 * Connector 出站网络配置的 HTTP 控制面客户端。
 *
 * 请求与响应都经过协议仓生成的运行时守卫；失败映射为统一的 KLineChartError，
 * 不静默返回默认值，也不在消费端补字段。
 */
import {
  ERROR_CODES,
  GENERIC_ERROR_CODES,
  KLineChartError,
  type KLineChartErrorCode,
} from '@/errors.js'
import {
  isErrorEnvelope,
  isSuccessEnvelope,
} from '@/data/provider/protocol/generated.js'
import {
  CONNECTOR_NETWORK_ENDPOINTS,
  type ConnectorNetworkClient,
  type ConnectorNetworkConfig,
  type HttpConnectorNetworkClientOptions,
  isConnectorNetworkConfig,
  isConnectorNetworkTestResult,
} from '../types.js'

const READ_TIMEOUT_MS = 10_000
const TEST_TIMEOUT_MS = 20_000

/** 组合调用方取消信号与硬超时；超时后由 fetch 抛出 AbortError。 */
function requestSignal(signal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs)
  return signal ? AbortSignal.any([signal, timeout]) : timeout
}

/** 规范化 Connector 根地址；空地址是宿主装配错误，不做回退。 */
function normalizeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '')
  if (trimmed.length === 0)
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, 'Connector base URL is empty')
  return trimmed
}

/** 失败 envelope 映射到前端错误码；业务消息原样保留给界面展示。 */
function envelopeErrorCode(code: string | undefined): KLineChartErrorCode {
  return code === 'INVALID_REQUEST' ? GENERIC_ERROR_CODES.INVALID_PARAM : ERROR_CODES.FETCH_FAILED
}

/**
 * 创建 HTTP 控制面客户端。
 *
 * @param options - 宿主注入的 fetch
 * @returns 控制面客户端
 */
export function createHttpConnectorNetworkClient(
  options: HttpConnectorNetworkClientOptions,
): ConnectorNetworkClient {
  const { fetchImpl } = options

  /** 发请求并把传输层异常转成稳定的 KLineChartError。 */
  async function send(
    baseUrl: string,
    path: string,
    init: RequestInit,
    signal: AbortSignal | undefined,
    timeoutMs: number,
  ): Promise<Response> {
    const root = normalizeBaseUrl(baseUrl)
    try {
      return await fetchImpl(`${root}${path}`, {
        ...init,
        signal: requestSignal(signal, timeoutMs),
      })
    } catch (cause) {
      const aborted = signal?.aborted === true
      throw new KLineChartError(
        aborted ? ERROR_CODES.FETCH_ABORTED : ERROR_CODES.CONNECTOR_UNREACHABLE,
        aborted
          ? '[connector/network] request aborted'
          : `[connector/network] network error: ${cause instanceof Error ? cause.message : String(cause)}`,
        { cause },
      )
    }
  }

  /** 解析 JSON body；失败 envelope 转成 KLineChartError。 */
  async function readPayload(response: Response): Promise<unknown> {
    if (response.status === 404) {
      throw new KLineChartError(
        ERROR_CODES.UNSUPPORTED_CAPABILITY,
        '[connector/network] connector does not expose network settings',
      )
    }
    let raw: unknown
    try {
      raw = await response.json()
    } catch (cause) {
      throw new KLineChartError(ERROR_CODES.FETCH_FAILED, '[connector/network] invalid JSON response', {
        cause,
      })
    }
    if (isErrorEnvelope(raw)) {
      throw new KLineChartError(
        envelopeErrorCode(raw.error.code),
        `[connector/network] ${raw.error.message}`,
      )
    }
    if (!response.ok) {
      throw new KLineChartError(
        ERROR_CODES.FETCH_FAILED,
        `[connector/network] request failed with HTTP ${response.status}`,
      )
    }
    if (!isSuccessEnvelope(raw)) {
      throw new KLineChartError(
        ERROR_CODES.FETCH_FAILED,
        '[connector/network] invalid success envelope',
      )
    }
    return raw.data
  }

  return {
    async read(baseUrl, signal) {
      const response = await send(
        baseUrl,
        CONNECTOR_NETWORK_ENDPOINTS.network,
        { method: 'GET' },
        signal,
        READ_TIMEOUT_MS,
      )
      const data = await readPayload(response)
      if (!isConnectorNetworkConfig(data)) {
        throw new KLineChartError(
          ERROR_CODES.FETCH_FAILED,
          '[connector/network] invalid ConnectorNetworkConfig',
        )
      }
      return data
    },

    async save(baseUrl, config, signal) {
      if (!isConnectorNetworkConfig(config)) {
        throw new KLineChartError(
          GENERIC_ERROR_CODES.INVALID_PARAM,
          '[connector/network] invalid ConnectorNetworkConfig',
        )
      }
      const response = await send(
        baseUrl,
        CONNECTOR_NETWORK_ENDPOINTS.network,
        {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        },
        signal,
        READ_TIMEOUT_MS,
      )
      if (response.status === 204) return
      await readPayload(response)
      throw new KLineChartError(
        ERROR_CODES.FETCH_FAILED,
        `[connector/network] unexpected save response HTTP ${response.status}`,
      )
    },

    async test(baseUrl, config, signal) {
      if (!isConnectorNetworkConfig(config)) {
        throw new KLineChartError(
          GENERIC_ERROR_CODES.INVALID_PARAM,
          '[connector/network] invalid ConnectorNetworkConfig',
        )
      }
      const response = await send(
        baseUrl,
        CONNECTOR_NETWORK_ENDPOINTS.test,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(config),
        },
        signal,
        TEST_TIMEOUT_MS,
      )
      const data = await readPayload(response)
      if (!isConnectorNetworkTestResult(data)) {
        throw new KLineChartError(
          ERROR_CODES.FETCH_FAILED,
          '[connector/network] invalid ConnectorNetworkTestResult',
        )
      }
      return data
    },
  }
}
