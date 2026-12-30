// OpenAI-compatible Provider 测试：URL 归一化、失败分类、重试取消、诊断、运行计划与宿主接线。
import type { FetchFunction } from '@earendil-works/pi-ai'
import { obj } from '@earendil-works/pi-schema'
import { describe, expect, it, vi } from 'vitest'
import {
  AgentRuntimeError,
  createOpenAiCompatibleRuntimeSupport,
  InMemoryProviderCredentialStore,
  InMemoryProviderSettingsStore,
  normalizeProviderBaseUrl,
  type OpenAiCompatibleProviderSettings,
  type OpenAiCompatibleRuntimeOptions,
  type ProviderApiProtocol,
  type ProviderDiagnostic,
  type ProviderHttpOptions,
  type ProviderRuntime,
  type RuntimeToolDefinition,
  requestProviderJson,
} from '../index'
import { createHostClient, providerSettingsDocument } from '../testing/host-client.js'

const secret = 'temporary-provider-credential'
const baseUrl = 'https://models.example.test/v1'

/** 构造 JSON 响应。 */
function json(value: unknown, status = 200, headers?: HeadersInit): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

/** 构造一组空的 Provider 存储。 */
function configuredStores() {
  return {
    credentials: new InMemoryProviderCredentialStore(),
    settings: new InMemoryProviderSettingsStore(),
  }
}

/** 仅响应 `/models` 的 Provider fetch 桩。 */
function providerFetch(): typeof globalThis.fetch {
  return vi.fn<FetchFunction>(async (input) => {
    if (String(input).endsWith('/models')) {
      return json({ object: 'list', data: [{ id: 'frontier-fast', name: 'Frontier Fast' }] })
    }
    return new Response('', { status: 404 })
  })
}

/** 写入一份已验证通过的 Provider 设置。 */
async function configure(
  credentials: InMemoryProviderCredentialStore,
  settings: InMemoryProviderSettingsStore,
  overrides: { protocol?: ProviderApiProtocol; headers?: Record<string, string> } = {},
): Promise<OpenAiCompatibleProviderSettings> {
  const value: OpenAiCompatibleProviderSettings = {
    baseUrl,
    headers: overrides.headers ?? {},
    modelId: 'frontier-fast',
    modelName: 'Frontier Fast',
    contextWindow: 32_768,
    maxOutputTokens: 16_384,
    reasoningEfforts: [],
    inputModalities: ['text'],
    protocol: overrides.protocol ?? 'openai-completions',
  }
  await credentials.write(secret)
  await settings.write(value)
  return value
}

/** 构造一个只用于计划断言的最简工具定义。 */
function tool(name: string, effect: RuntimeToolDefinition['effect']): RuntimeToolDefinition {
  return {
    name,
    label: name,
    description: name,
    parameters: obj({}),
    effect,
    executionMode: effect === 'read' ? 'parallel' : 'sequential',
    async execute() {
      return { content: name, summary: name }
    },
  }
}

/** 捕获必须失败的 Provider 调用并断言抛出的是运行时错误。 */
async function captureError(promise: Promise<unknown>): Promise<AgentRuntimeError> {
  try {
    await promise
  } catch (error) {
    if (error instanceof AgentRuntimeError) return error
    throw error
  }
  throw new Error('Expected the operation to fail')
}

/** 给请求测试补默认 HTTP 运行参数。 */
function httpOptions(
  fetch: typeof globalThis.fetch,
  overrides: Partial<ProviderHttpOptions> = {},
): ProviderHttpOptions {
  return {
    fetch,
    runtime: 'browser',
    now: () => 0,
    sleep: async () => undefined,
    ...overrides,
  }
}

/** 永不自行返回的 fetch；只有中止信号能结束它。 */
function hangingFetch(): FetchFunction {
  return vi.fn<FetchFunction>(
    async (_input, init) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(init.signal?.reason), { once: true })
      }),
  )
}

/** 构造运行时支持对象，默认使用浏览器环境与 `/models` 桩。 */
function createSupport(
  credentials: InMemoryProviderCredentialStore,
  settings: InMemoryProviderSettingsStore,
  overrides: Partial<OpenAiCompatibleRuntimeOptions> = {},
) {
  return createOpenAiCompatibleRuntimeSupport({
    credentials,
    settings,
    runtime: 'browser',
    fetch: providerFetch(),
    ...overrides,
  })
}

/** 从运行计划里取出流式 fetch 包装器。 */
async function streamFetchFor(
  runtime: ProviderRuntime,
  fetch: typeof globalThis.fetch,
  options: {
    headers?: Record<string, string>
    diagnostics?: (diagnostic: ProviderDiagnostic) => void
  } = {},
) {
  const { credentials, settings } = configuredStores()
  await configure(credentials, settings, { headers: options.headers })
  const support = createSupport(credentials, settings, {
    runtime,
    fetch,
    ...(options.diagnostics === undefined ? {} : { diagnostics: options.diagnostics }),
  })
  const plan = await support.createPlan({ sessionId: '1', mode: 'build' })
  const streamFetch = plan.streamOptions?.fetch
  if (!streamFetch) throw new Error('Expected the plan to include a stream fetch wrapper')
  return streamFetch
}

describe('OpenAI-compatible Provider URL validation', () => {
  it.each([
    ['https://models.example.test/v1///', 'https://models.example.test/v1'],
    [' http://192.168.31.243:8100/v1/ ', 'http://192.168.31.243:8100/v1'],
    ['https://models.example.test', 'https://models.example.test'],
  ])('normalizes %s', (input, expected) => {
    expect(normalizeProviderBaseUrl(input)).toBe(expected)
  })

  it.each([
    ['file URL', 'file:///tmp/provider'],
    ['invalid URL', 'not a url'],
    ['embedded credentials', 'https://user:pass@example.test/v1'],
    ['query string', 'https://example.test/v1?key=value'],
    ['fragment', 'https://example.test/v1#section'],
  ])('rejects %s', (_label, url) => {
    expect(() => normalizeProviderBaseUrl(url)).toThrowError(
      expect.objectContaining<Partial<AgentRuntimeError>>({ code: 'INVALID_PAYLOAD' }),
    )
  })
})

describe('OpenAI-compatible Provider HTTP failures', () => {
  it.each([
    [401, 'PROVIDER_AUTHENTICATION', false, 1],
    [403, 'PROVIDER_PERMISSION', false, 1],
    [404, 'PROVIDER_MODEL_NOT_FOUND', false, 1],
    [429, 'PROVIDER_RATE_LIMITED', true, 3],
    [503, 'PROVIDER_UNAVAILABLE', true, 3],
    [400, 'PROVIDER_ERROR', false, 1],
  ] as const)(
    'maps HTTP %i to %s with %i attempt(s)',
    async (status, code, retryable, expectedCalls) => {
      const responses: Response[] = []
      const fetch = vi.fn<FetchFunction>(async () => {
        const response = json(
          {
            error: {
              message: 'Provider returned error',
              code: status,
              metadata: { raw: 'temporarily rate-limited upstream', ignored: secret },
            },
          },
          status,
        )
        responses.push(response)
        return response
      })
      const error = await captureError(
        requestProviderJson('https://example.test', {}, httpOptions(fetch, { maxRetries: 2 })),
      )
      expect(error).toMatchObject({
        code,
        message: 'Provider returned error',
        providerCode: String(status),
        raw: 'temporarily rate-limited upstream',
        retryable,
      })
      expect(fetch).toHaveBeenCalledTimes(expectedCalls)
      expect(responses.at(-1)?.bodyUsed).toBe(true)
    },
  )

  it('reports Retry-After seconds when a 429 response has no provider message', async () => {
    const fetch = vi.fn<FetchFunction>(
      async () => new Response('', { status: 429, headers: { 'retry-after': '2' } }),
    )
    const error = await captureError(
      requestProviderJson('https://example.test', {}, httpOptions(fetch)),
    )
    expect(error).toMatchObject({
      code: 'PROVIDER_RATE_LIMITED',
      message: 'The Provider rate-limited the request. Retry after 2 seconds.',
      retryable: true,
    })
  })

  it('retries a retryable status after Retry-After and returns the next JSON body', async () => {
    const fetch = vi
      .fn<FetchFunction>()
      .mockResolvedValueOnce(new Response('', { status: 429, headers: { 'retry-after': '2' } }))
      .mockResolvedValueOnce(json({ ok: true }))
    const sleep = vi.fn(async () => undefined)
    const diagnostics: ProviderDiagnostic[] = []
    const result = await requestProviderJson(
      'https://example.test',
      {},
      httpOptions(fetch, {
        now: () => 1_000,
        sleep,
        maxRetries: 1,
        diagnostics: (diagnostic) => diagnostics.push(diagnostic),
      }),
    )
    expect(result).toEqual({ ok: true })
    expect(sleep).toHaveBeenCalledWith(2_000, undefined)
    expect(diagnostics.map((diagnostic) => diagnostic.phase)).toEqual([
      'request',
      'response',
      'retry',
      'request',
      'response',
    ])
  })

  it('maps request timeout to PROVIDER_TIMEOUT instead of a transport failure', async () => {
    const diagnostics: ProviderDiagnostic[] = []
    const error = await captureError(
      requestProviderJson(
        'https://example.test',
        {},
        httpOptions(hangingFetch(), {
          timeoutMs: 5,
          diagnostics: (diagnostic) => diagnostics.push(diagnostic),
        }),
      ),
    )
    expect(error).toMatchObject({
      code: 'PROVIDER_TIMEOUT',
      message: 'The Provider request timed out.',
      retryable: true,
    })
    expect(diagnostics.at(-1)).toMatchObject({ phase: 'failure', code: 'PROVIDER_TIMEOUT' })
  })

  it('maps an already aborted signal to ABORTED without calling fetch', async () => {
    const controller = new AbortController()
    controller.abort(new DOMException('cancelled', 'AbortError'))
    const fetch = vi.fn<FetchFunction>(async () => json({ ok: true }))
    const error = await captureError(
      requestProviderJson(
        'https://example.test',
        {},
        httpOptions(fetch, { signal: controller.signal }),
      ),
    )
    expect(error).toMatchObject({ code: 'ABORTED', retryable: false })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('maps in-flight cancellation to ABORTED', async () => {
    const controller = new AbortController()
    const pending = requestProviderJson(
      'https://example.test',
      {},
      httpOptions(hangingFetch(), { signal: controller.signal, timeoutMs: 1_000 }),
    )
    controller.abort(new DOMException('cancelled', 'AbortError'))
    const error = await captureError(pending)
    expect(error).toMatchObject({ code: 'ABORTED', retryable: false })
  })

  it('maps malformed JSON and records body shape without exposing upstream data', async () => {
    const diagnostics: ProviderDiagnostic[] = []
    const fetch = vi.fn<FetchFunction>(
      async () => new Response(`{"secret":"${secret}"`, { status: 200 }),
    )
    const error = await captureError(
      requestProviderJson(
        'https://example.test/v1',
        {},
        httpOptions(fetch, { diagnostics: (diagnostic) => diagnostics.push(diagnostic) }),
      ),
    )
    expect(error).toMatchObject({
      code: 'PROVIDER_MALFORMED_RESPONSE',
      message: 'The Provider returned malformed JSON.',
      retryable: true,
    })
    expect(diagnostics.at(-1)).toMatchObject({
      phase: 'failure',
      code: 'PROVIDER_MALFORMED_RESPONSE',
      responseBodyShape: 'json-like',
    })
    expect(diagnostics.at(-1)?.responseBodyBytes).toBeGreaterThan(0)
    expect(JSON.stringify(diagnostics)).not.toContain(secret)
  })

  it.each([
    ['browser', 'The browser could not complete the Provider request.', /CORS/],
    ['node', 'The app could not reach the Provider.', /network connection/],
  ] as const)(
    'classifies a %s transport failure with runtime-aware guidance',
    async (runtime, message, actionPattern) => {
      const cause = new TypeError('Failed to fetch')
      const fetch = vi.fn<FetchFunction>(async () => {
        throw cause
      })
      const error = await captureError(
        requestProviderJson('https://example.test/v1', {}, httpOptions(fetch, { runtime })),
      )
      expect(error).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', message, retryable: true })
      expect(error.recommendedAction).toMatch(actionPattern)
      expect(error.cause).toBe(cause)
    },
  )

  it('emits sanitized diagnostics and keeps underlying transport details out of them', async () => {
    const diagnostics: ProviderDiagnostic[] = []
    const fetch = vi.fn<FetchFunction>(async () => {
      throw new TypeError('network detail must not be logged')
    })
    await captureError(
      requestProviderJson(
        'https://user:pass@example.test/v1?token=secret#fragment',
        {},
        httpOptions(fetch, {
          stage: 'catalog',
          diagnostics: (diagnostic) => diagnostics.push(diagnostic),
        }),
      ),
    )
    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          phase: 'request',
          url: 'https://example.test/v1',
          stage: 'catalog',
        }),
        expect.objectContaining({ phase: 'failure', code: 'PROVIDER_UNAVAILABLE' }),
      ]),
    )
    expect(JSON.stringify(diagnostics)).not.toContain('secret')
    expect(JSON.stringify(diagnostics)).not.toContain('user:pass')
    expect(JSON.stringify(diagnostics)).not.toContain('network detail')
  })

  it('does not let a failing diagnostic sink change the request result', async () => {
    const fetch = vi.fn<FetchFunction>(async () => json({ ok: true }))
    const result = await requestProviderJson(
      'https://example.test',
      {},
      httpOptions(fetch, {
        diagnostics: () => {
          throw new Error('sink failed')
        },
      }),
    )
    expect(result).toEqual({ ok: true })
  })
})

describe('OpenAI-compatible runtime support', () => {
  it('keeps volatile context out of the system prompt', async () => {
    const { credentials, settings } = configuredStores()
    await configure(credentials, settings)
    const support = createSupport(credentials, settings, {
      now: () => Date.UTC(2026, 10, 17, 1, 0, 0),
      tools: () => [tool('chart.read', 'read')],
    })
    const plan = await support.createPlan({
      sessionId: '1',
      mode: 'plan',
      context: {
        items: [{ kind: 'chart-symbol', value: { symbol: 'BTCUSDT', name: null } }],
      },
    })
    expect(plan.model.id).toBe('frontier-fast')
    expect(plan.streamOptions?.fetch).toBeTypeOf('function')
    expect(plan.systemPrompt).not.toContain('2026-11-17')
    expect(plan.systemPrompt).not.toContain('BTCUSDT')
    expect(plan.mode).toBe('plan')
    expect(plan.turnContext).toContain('2026-11-17')
    expect(plan.turnContext).toContain('BTCUSDT')
  })

  it('rejects runs before network access when settings are not verified', async () => {
    const { credentials, settings } = configuredStores()
    await credentials.write(secret)
    const support = createSupport(credentials, settings)
    await expect(support.createPlan({ sessionId: '1', mode: 'plan' })).rejects.toMatchObject({
      code: 'PROVIDER_NOT_CONFIGURED',
    })
  })

  it('keeps tools and the system prompt identical across plan and build while carrying the run mode', async () => {
    const { credentials, settings } = configuredStores()
    await configure(credentials, settings)
    const support = createSupport(credentials, settings, {
      tools: () => [tool('chart.read', 'read'), tool('chart.write', 'write')],
    })
    const planMode = await support.createPlan({ sessionId: '1', mode: 'plan' })
    const buildMode = await support.createPlan({ sessionId: '1', mode: 'build' })
    expect(planMode.tools.map((item) => item.name)).toEqual(['chart.read', 'chart.write'])
    expect(buildMode.tools.map((item) => item.name)).toEqual(['chart.read', 'chart.write'])
    expect(planMode.mode).toBe('plan')
    expect(buildMode.mode).toBe('build')
    expect(planMode.systemPrompt).toBe(buildMode.systemPrompt)
    expect(planMode.systemPrompt).not.toContain('Current mode:')
  })

  it('completes non-conversation text with an explicit model and credentials', async () => {
    const { credentials } = configuredStores()
    const settings = new InMemoryProviderSettingsStore()
    const configured = await configure(credentials, settings)
    const stream = [
      'data: {"id":"chatcmpl-1","object":"chat.completion.chunk","created":1,"model":"frontier-fast","choices":[{"index":0,"delta":{"role":"assistant","content":"Bitcoin trend"},"finish_reason":null}]}',
      'data: {"id":"chatcmpl-1","object":"chat.completion.chunk","created":1,"model":"frontier-fast","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}',
      'data: [DONE]',
    ].join('\n\n')
    const fetch = vi.fn<FetchFunction>(
      async () =>
        new Response(`${stream}\n\n`, {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
    )
    const support = createSupport(credentials, settings, { fetch })
    const text = await support.completeText({
      settings: configured,
      apiKey: secret,
      systemPrompt: 'system prompt',
      prompt: 'user prompt',
      temperature: 0.2,
      maxTokens: 64,
    })
    expect(text).toBe('Bitcoin trend')
    const body: unknown = JSON.parse(String(fetch.mock.calls[0]?.[1]?.body))
    expect(body).toMatchObject({
      max_tokens: 64,
      temperature: 0.2,
      messages: [
        { role: 'system', content: 'system prompt' },
        { role: 'user', content: 'user prompt' },
      ],
    })
  })

  it('discovers models from the Provider catalog', async () => {
    const { credentials, settings } = configuredStores()
    const support = createSupport(credentials, settings)
    await credentials.write(secret)
    const catalog = await support.catalog.listModels({ baseUrl, apiKey: secret })
    expect(catalog.map((model) => model.id)).toEqual(['frontier-fast'])
  })

  it('propagates declared image input into the runtime model plan', async () => {
    const { credentials, settings } = configuredStores()
    const support = createSupport(credentials, settings)
    await credentials.write(secret)
    await settings.write({
      baseUrl,
      headers: {},
      modelId: 'vision',
      modelName: 'Vision',
      maxOutputTokens: 16_384,
      reasoningEfforts: [],
      inputModalities: ['text', 'image'],
      protocol: 'openai-completions',
    })
    const plan = await support.createPlan({ sessionId: '1', mode: 'build' })
    expect(plan.model.input).toEqual(['text', 'image'])
  })

  it('keeps additional request headers out of the catalog request', async () => {
    const { credentials, settings } = configuredStores()
    const fetchSpy = vi.fn<FetchFunction>(async () =>
      json({ object: 'list', data: [{ id: 'frontier-fast' }] }),
    )
    const support = createSupport(credentials, settings, { fetch: fetchSpy })
    await credentials.write(secret)
    await support.catalog.listModels({ baseUrl })
    const headers = new Headers(fetchSpy.mock.calls[0]?.[1]?.headers)
    // 浏览器预检只允许固定的几个头；目录请求多带一个头就会被整条拦掉。
    expect([...headers.keys()].sort()).toEqual(['accept', 'authorization'])
    expect(headers.get('authorization')).toBe(`Bearer ${secret}`)
  })

  it('maps an invalid model catalog to PROVIDER_MALFORMED_RESPONSE', async () => {
    const { credentials, settings } = configuredStores()
    const fetch = vi.fn<FetchFunction>(async () => json({ object: 'list', data: [] }))
    const support = createSupport(credentials, settings, { fetch })
    await credentials.write(secret)
    const error = await captureError(support.catalog.listModels({ baseUrl }))
    expect(error).toMatchObject({
      code: 'PROVIDER_MALFORMED_RESPONSE',
      message: 'The Provider returned an invalid model catalog.',
      retryable: true,
    })
  })

  it('merges additional headers and records stream diagnostics on success', async () => {
    const diagnostics: ProviderDiagnostic[] = []
    const baseFetch = vi.fn<FetchFunction>(
      async () =>
        new Response('data: [DONE]\n\n', {
          status: 200,
          headers: { 'content-type': 'text/event-stream' },
        }),
    )
    const streamFetch = await streamFetchFor('browser', baseFetch, {
      headers: { 'X-Title': 'demo' },
      diagnostics: (diagnostic) => diagnostics.push(diagnostic),
    })
    const response = await streamFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })
    expect(response.status).toBe(200)
    const headers = new Headers(baseFetch.mock.calls[0]?.[1]?.headers)
    expect(headers.get('x-title')).toBe('demo')
    expect(headers.get('content-type')).toBe('application/json')
    expect(diagnostics).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ phase: 'request', stage: 'stream', method: 'POST' }),
        expect.objectContaining({
          phase: 'response',
          stage: 'stream',
          status: 200,
          contentType: 'text/event-stream',
        }),
      ]),
    )
  })

  it.each([
    ['browser', 'The browser could not complete the Provider request.', /CORS/],
    ['node', 'The app could not reach the Provider.', /network connection/],
  ] as const)(
    'classifies a %s stream transport failure with runtime-aware guidance',
    async (runtime, message, actionPattern) => {
      const cause = new TypeError('Failed to fetch')
      const baseFetch = vi.fn<FetchFunction>(async () => {
        throw cause
      })
      const diagnostics: ProviderDiagnostic[] = []
      const streamFetch = await streamFetchFor(runtime, baseFetch, {
        diagnostics: (diagnostic) => diagnostics.push(diagnostic),
      })
      const error = await captureError(
        streamFetch(`${baseUrl}/chat/completions`, { method: 'POST' }),
      )
      expect(error).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', message, retryable: true })
      expect(error.recommendedAction).toMatch(actionPattern)
      expect(error.cause).toBe(cause)
      expect(diagnostics.at(-1)).toMatchObject({
        phase: 'failure',
        stage: 'stream',
        code: 'PROVIDER_UNAVAILABLE',
      })
    },
  )

  it('preserves cancellation reasons on stream requests', async () => {
    const aborted = new DOMException('cancelled', 'AbortError')
    const controller = new AbortController()
    const baseFetch = vi.fn<FetchFunction>(async () => {
      controller.abort(aborted)
      throw aborted
    })
    const diagnostics: ProviderDiagnostic[] = []
    const streamFetch = await streamFetchFor('browser', baseFetch, {
      diagnostics: (diagnostic) => diagnostics.push(diagnostic),
    })
    const outcome = await streamFetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
    }).then(
      () => undefined,
      (caught: unknown) => caught,
    )
    expect(outcome).toBe(aborted)
    expect(diagnostics.at(-1)).toMatchObject({
      phase: 'failure',
      stage: 'stream',
      code: 'ABORTED',
    })
  })
})

describe('Agent host Provider wiring', () => {
  it.each([
    ['browser', 'The browser could not complete the Provider request.'],
    ['node', 'The app could not reach the Provider.'],
  ] as const)(
    'passes %s runtime and diagnostics through AgentHost',
    async (providerRuntime, message) => {
      const diagnostics: ProviderDiagnostic[] = []
      const pair = await createHostClient({
        initialSettings: providerSettingsDocument(),
        providerRuntime,
        diagnostics: (diagnostic) => diagnostics.push(diagnostic),
        fetch: vi.fn<FetchFunction>(async () => {
          throw new TypeError('Failed to fetch')
        }),
      })
      const error = await captureError(pair.client.refreshModels('pf_main'))
      expect(error).toMatchObject({ code: 'PROVIDER_UNAVAILABLE', message })
      expect(diagnostics.some((diagnostic) => diagnostic.phase === 'failure')).toBe(true)
      expect(diagnostics.at(-1)).toMatchObject({
        phase: 'failure',
        stage: 'catalog',
        code: 'PROVIDER_UNAVAILABLE',
      })
      await pair.dispose()
    },
  )
})
