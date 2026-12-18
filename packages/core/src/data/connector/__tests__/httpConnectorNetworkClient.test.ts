/**
 * Connector 控制面 HTTP 客户端：契约校验、请求形状与错误映射。
 */
import { ERROR_CODES, GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { describe, expect, it, vi } from 'vitest'
import { createHttpConnectorNetworkClient } from '../impl/httpConnectorNetworkClient.js'
import type { ConnectorNetworkConfig } from '../types.js'

const BASE_URL = 'http://127.0.0.1:8091'
const MANUAL: ConnectorNetworkConfig = {
  mode: 'manual',
  proxy: { scheme: 'socks5', host: '127.0.0.1', port: 7890 },
}

/** 构造 JSON 响应。 */
function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

/** 用给定实现创建客户端。 */
function clientFor(fetchImpl: typeof fetch) {
  return createHttpConnectorNetworkClient({ fetchImpl })
}

/** 收集请求并返回预设响应。 */
function recordingFetch(response: Response | (() => Response)) {
  const calls: Array<{ url: string; init: RequestInit }> = []
  const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
    calls.push({ url: String(input), init: init ?? {} })
    return typeof response === 'function' ? response() : response.clone()
  })
  return { calls, fetchImpl }
}

describe('createHttpConnectorNetworkClient', () => {
  it('reads and validates the persisted network config', async () => {
    const { calls, fetchImpl } = recordingFetch(
      jsonResponse(200, { data: MANUAL, requestId: 'r1' }),
    )
    const client = createHttpConnectorNetworkClient({ fetchImpl })
    await expect(client.read(`${BASE_URL}/`)).resolves.toEqual(MANUAL)
    expect(calls).toHaveLength(1)
    expect(calls[0]?.url).toBe(`${BASE_URL}/api/v2/connector/network`)
    expect(calls[0]?.init.method).toBe('GET')
  })

  it.each([
    [
      'HTTP error envelope',
      () =>
        jsonResponse(400, {
          error: { code: 'INVALID_REQUEST', message: 'proxy port invalid' },
          requestId: 'r1',
        }),
      GENERIC_ERROR_CODES.INVALID_PARAM,
      'proxy port invalid',
    ],
    [
      'unexpected envelope shape',
      () => jsonResponse(200, { data: { mode: 'manual' }, requestId: 'r1' }),
      ERROR_CODES.FETCH_FAILED,
      'invalid ConnectorNetworkConfig',
    ],
    [
      'non-JSON body',
      () => new Response('not-json', { status: 500 }),
      ERROR_CODES.FETCH_FAILED,
      'invalid JSON response',
    ],
    [
      'connector without control endpoint',
      () => new Response('not found', { status: 404 }),
      ERROR_CODES.UNSUPPORTED_CAPABILITY,
      'does not expose network settings',
    ],
  ])('rejects read on %s', async (_label, response, code, message) => {
    const { fetchImpl } = recordingFetch(response)
    const client = createHttpConnectorNetworkClient({ fetchImpl })
    await expect(client.read(BASE_URL)).rejects.toMatchObject({ code, message: expect.stringContaining(message) })
  })

  it.each([
    ['direct', { mode: 'direct' }],
    ['environment', { mode: 'environment' }],
    ['manual', MANUAL],
  ] as const)('saves %s config as full replacement', async (_label, config) => {
    const { calls, fetchImpl } = recordingFetch(new Response(null, { status: 204 }))
    const client = createHttpConnectorNetworkClient({ fetchImpl })
    await expect(client.save(BASE_URL, config)).resolves.toBeUndefined()
    expect(calls[0]?.init.method).toBe('PUT')
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(config)
  })

  it.each([
    ['ok', { status: 'ok', latencyMs: 42 }, { status: 'ok', latencyMs: 42 }],
    [
      'failed',
      { status: 'failed', stage: 'proxy-handshake', message: 'CONNECT 407' },
      { status: 'failed', stage: 'proxy-handshake', message: 'CONNECT 407' },
    ],
  ])('tests a candidate config and returns %s', async (_label, result, expected) => {
    const { calls, fetchImpl } = recordingFetch(
      jsonResponse(200, { data: result, requestId: 'r1' }),
    )
    const client = createHttpConnectorNetworkClient({ fetchImpl })
    await expect(client.test(BASE_URL, MANUAL)).resolves.toEqual(expected)
    expect(calls[0]?.url).toBe(`${BASE_URL}/api/v2/connector/network/test`)
    expect(calls[0]?.init.method).toBe('POST')
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(MANUAL)
  })

  it.each([
    [
      'network failure',
      (): Promise<Response> => Promise.reject(new TypeError('fetch failed')),
      false,
      ERROR_CODES.CONNECTOR_UNREACHABLE,
    ],
    [
      'caller abort',
      (_url: string, init?: RequestInit): Promise<Response> =>
        new Promise((_resolve, reject) => {
          if (init?.signal?.aborted) {
            reject(init.signal.reason)
            return
          }
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
        }),
      true,
      ERROR_CODES.FETCH_ABORTED,
    ],
  ])('maps %s to KLineChartError', async (_label, handler, abortedByCaller, code) => {
    const controller = new AbortController()
    const fetchImpl: typeof fetch = vi.fn(async (input, init) => {
      if (abortedByCaller) controller.abort()
      return handler(String(input), init)
    })
    const call = clientFor(fetchImpl).read(
      BASE_URL,
      abortedByCaller ? controller.signal : undefined,
    )
    await expect(call).rejects.toMatchObject({ code })
    await expect(call).rejects.toBeInstanceOf(KLineChartError)
  })

  it('rejects empty base URLs before issuing a request', async () => {
    const { calls, fetchImpl } = recordingFetch(jsonResponse(200, {}))
    await expect(clientFor(fetchImpl).read('   ')).rejects.toMatchObject({
      code: GENERIC_ERROR_CODES.INVALID_PARAM,
    })
    expect(calls).toHaveLength(0)
  })
})
