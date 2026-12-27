// 验证六个网络搜索提供商的请求契约、结果解析、错误分类与运行时工具契约。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { describe, expect, it, vi } from 'vitest'

import { AgentRuntimeError } from '../../contracts/errors.js'
import { DEEPSEEK_WEB_SEARCH_PROVIDER } from '../impl/deepseek-web-search-provider.js'
import { EXA_WEB_SEARCH_PROVIDER } from '../impl/exa-web-search-provider.js'
import { FIRECRAWL_WEB_SEARCH_PROVIDER } from '../impl/firecrawl-web-search-provider.js'
import { PARALLEL_WEB_SEARCH_PROVIDER } from '../impl/parallel-web-search-provider.js'
import { TAVILY_WEB_SEARCH_PROVIDER } from '../impl/tavily-web-search-provider.js'
import { TINYFISH_WEB_SEARCH_PROVIDER } from '../impl/tinyfish-web-search-provider.js'
import { createToolContext, expectToolResult } from '../../testing/tool-context.js'
import { createWebSearchTool } from '../impl/web-search-tool.js'
import type { WebSearchProviderDescriptor, WebSearchSource } from '../types.js'
import {
  fireCrawlSuccess,
  isAgentRuntimeError,
  jsonResponse,
  rejectionOf,
  resultEnvelope,
  searchContext,
  sseResponse,
  textEnvelope,
} from './web-search-fixtures.js'

const EXA_TEXT = [
  'Title: KLineChart docs',
  'URL: https://example.com/docs',
  'Published: 2026-09-08',
  'Author: Exa',
  'Highlights:',
  'Documentation content.',
  '',
  '---',
  '',
  'Title: Second result',
  'URL: https://example.com/second',
  'Published: N/A',
  'Author: N/A',
  'Highlights:',
  'Second snippet.',
].join('\n')

const PARALLEL_RESULT = resultEnvelope({
  structuredContent: {
    results: [
      {
        url: 'https://example.com/parallel',
        title: 'Parallel result',
        publish_date: '2026-01-02T00:00:00Z',
        excerpts: ['First excerpt', 'Second excerpt'],
      },
    ],
  },
})

const TINYFISH_RESULT = JSON.stringify({
  results: [{ url: 'https://example.com/tiny', title: 'Tiny result', snippet: 'Tiny snippet' }],
})

/** 错误分类用例：统一覆盖 REST HTTP 状态与 MCP 工具/协议错误。 */
interface ErrorClassificationCase {
  readonly name: string
  readonly descriptor: WebSearchProviderDescriptor
  readonly response: () => Response
  readonly code: string
  readonly retryable: boolean
  readonly rawContains?: string
}

/** 上游响应不可读的格式错误用例。 */
interface MalformedResponseCase {
  readonly name: string
  readonly descriptor: WebSearchProviderDescriptor
  readonly response: () => Response
}

const HTTP_ERROR_CASES = [
  [401, 'PROVIDER_AUTHENTICATION', false],
  [403, 'PROVIDER_PERMISSION', false],
  [429, 'PROVIDER_RATE_LIMITED', false],
  [402, 'PROVIDER_QUOTA_EXCEEDED', false],
  [432, 'PROVIDER_QUOTA_EXCEEDED', false],
  [500, 'PROVIDER_UNAVAILABLE', true],
  [400, 'PROVIDER_ERROR', false],
] as const

const errorClassificationCases: readonly ErrorClassificationCase[] = [
  ...HTTP_ERROR_CASES.map(([status, code, retryable]) => ({
    name: `Tavily HTTP ${status}`,
    descriptor: TAVILY_WEB_SEARCH_PROVIDER,
    response: () => jsonResponse({ error: 'upstream failed' }, status),
    code,
    retryable,
    rawContains: 'upstream failed',
  })),
  {
    name: 'Exa Key 无效工具错误',
    descriptor: EXA_WEB_SEARCH_PROVIDER,
    response: () =>
      sseResponse(textEnvelope('web_search_exa error (401): Invalid API key.', true)),
    code: 'PROVIDER_AUTHENTICATION',
    retryable: false,
  },
  {
    name: 'Exa 工具级限流',
    descriptor: EXA_WEB_SEARCH_PROVIDER,
    response: () =>
      sseResponse(textEnvelope('web_search_exa error (429): Too many requests.', true)),
    code: 'PROVIDER_RATE_LIMITED',
    retryable: false,
  },
  {
    name: 'Exa JSON-RPC 限流',
    descriptor: EXA_WEB_SEARCH_PROVIDER,
    response: () =>
      sseResponse({
        jsonrpc: '2.0',
        id: 1,
        error: { code: -32000, message: "You've hit Exa's free MCP rate limit." },
      }),
    code: 'PROVIDER_RATE_LIMITED',
    retryable: false,
  },
  {
    name: 'Exa 工具级额度耗尽',
    descriptor: EXA_WEB_SEARCH_PROVIDER,
    response: () =>
      sseResponse(textEnvelope('web_search_exa error (402): Payment required.', true)),
    code: 'PROVIDER_QUOTA_EXCEEDED',
    retryable: false,
  },
]

const malformedResponseCases: readonly MalformedResponseCase[] = [
  {
    name: 'Exa 响应不是 JSON',
    descriptor: EXA_WEB_SEARCH_PROVIDER,
    response: () => new Response('event: message\ndata: not json\n\n', { status: 200 }),
  },
  {
    name: 'Exa 出现结果块标记却无法解析',
    descriptor: EXA_WEB_SEARCH_PROVIDER,
    response: () =>
      sseResponse(textEnvelope('Title: broken block\nHighlights:\nno url here')),
  },
  {
    name: 'Firecrawl JSON 缺少 data.web',
    descriptor: FIRECRAWL_WEB_SEARCH_PROVIDER,
    response: () => sseResponse(textEnvelope(JSON.stringify({ success: true, data: {} }))),
  },
]

/** 一个提供商的请求与结果归一化用例。 */
interface ProviderOutputCase {
  readonly name: string
  readonly descriptor: WebSearchProviderDescriptor
  readonly apiKey?: string
  readonly response: () => Response
  readonly expectedUrl: string
  readonly expectedHeaders: Readonly<Record<string, string>>
  readonly expectedBody: unknown
  readonly expectedSources: readonly WebSearchSource[]
}

/** 生成请求断言：校验 URL、关键请求头与可选 JSON 请求体。 */
function expectRequest(
  fetch: ReturnType<typeof vi.fn>,
  expected: {
    url: string
    headers?: Readonly<Record<string, string>>
    body?: unknown
  },
): void {
  const call = fetch.mock.calls[0]
  if (!call) throw new Error('Expected fetch to be called.')
  expect(String(call[0])).toBe(expected.url)
  const init = call[1]
  if (!init) throw new Error('Expected fetch init.')
  const headers = new Headers(init.headers)
  for (const [name, value] of Object.entries(expected.headers ?? {})) {
    expect(headers.get(name)).toBe(value)
  }
  if (expected.body !== undefined) {
    expect(JSON.parse(String(init.body))).toEqual(expected.body)
  }
}

describe('web search provider descriptors', () => {
  it.each([
    [EXA_WEB_SEARCH_PROVIDER, 'exa', 'Exa', false],
    [FIRECRAWL_WEB_SEARCH_PROVIDER, 'firecrawl', 'Firecrawl', false],
    [PARALLEL_WEB_SEARCH_PROVIDER, 'parallel', 'Parallel', false],
    [TAVILY_WEB_SEARCH_PROVIDER, 'tavily', 'Tavily', false],
    [TINYFISH_WEB_SEARCH_PROVIDER, 'tinyfish', 'TinyFish', false],
    [DEEPSEEK_WEB_SEARCH_PROVIDER, 'deepseek', 'DeepSeek', true],
  ] as const)('$id 描述符声明正确的能力与 Key 要求', (descriptor, id, name, apiKeyRequired) => {
    expect(descriptor).toMatchObject({ id, name, apiKeyRequired })
    expect(descriptor.apiKeyUrl).toMatch(/^https:\/\//)
  })
})

describe('web search providers', () => {
  const cases: readonly ProviderOutputCase[] = [
    {
      name: 'Exa 免密钥 SSE 文本块',
      descriptor: EXA_WEB_SEARCH_PROVIDER,
      apiKey: undefined,
      response: () => sseResponse(textEnvelope(EXA_TEXT)),
      expectedUrl: 'https://mcp.exa.ai/mcp',
      expectedHeaders: {},
      expectedBody: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'web_search_exa',
          arguments: { query: 'KLineChart', numResults: 3 },
        },
      },
      expectedSources: [
        {
          title: 'KLineChart docs',
          url: 'https://example.com/docs',
          snippet: 'Documentation content.',
          publishedAt: '2026-09-08',
        },
        {
          title: 'Second result',
          url: 'https://example.com/second',
          snippet: 'Second snippet.',
        },
      ],
    },
    {
      name: 'Exa 带 Key 时放在查询参数',
      descriptor: EXA_WEB_SEARCH_PROVIDER,
      apiKey: 'exa-key',
      response: () =>
        sseResponse(textEnvelope('Title: Exa\nURL: https://example.com/exa\nHighlights:\nExa keyed')),
      expectedUrl: 'https://mcp.exa.ai/mcp?exaApiKey=exa-key',
      expectedHeaders: {},
      expectedBody: undefined,
      expectedSources: [
        { title: 'Exa', url: 'https://example.com/exa', snippet: 'Exa keyed' },
      ],
    },
    {
      name: 'Firecrawl 带 Key 的 MCP 调用与 JSON 文本解析',
      descriptor: FIRECRAWL_WEB_SEARCH_PROVIDER,
      apiKey: 'fire-key',
      response: fireCrawlSuccess,
      expectedUrl: 'https://mcp.firecrawl.dev/v2/mcp',
      expectedHeaders: { Authorization: 'Bearer fire-key' },
      expectedBody: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'firecrawl_search', arguments: { query: 'KLineChart', limit: 3 } },
      },
      expectedSources: [
        { title: 'Fire result', url: 'https://example.com/fire', snippet: 'Fire snippet' },
      ],
    },
    {
      name: 'Parallel 带 Key 读取 structuredContent',
      descriptor: PARALLEL_WEB_SEARCH_PROVIDER,
      apiKey: 'parallel-key',
      response: () => sseResponse(PARALLEL_RESULT),
      expectedUrl: 'https://search.parallel.ai/mcp',
      expectedHeaders: { Authorization: 'Bearer parallel-key' },
      expectedBody: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'web_search',
          arguments: { objective: 'KLineChart', search_queries: ['KLineChart'] },
        },
      },
      expectedSources: [
        {
          title: 'Parallel result',
          url: 'https://example.com/parallel',
          snippet: 'First excerpt\n\nSecond excerpt',
          publishedAt: '2026-01-02T00:00:00Z',
        },
      ],
    },
    {
      name: 'Tavily 免密钥使用 keyless 头',
      descriptor: TAVILY_WEB_SEARCH_PROVIDER,
      apiKey: undefined,
      response: () =>
        jsonResponse({
          results: [
            { title: 'Tavily result', url: 'https://example.com/tavily', content: 'Tavily snippet' },
          ],
        }),
      expectedUrl: 'https://api.tavily.com/search',
      expectedHeaders: { 'X-Tavily-Access-Mode': 'keyless' },
      expectedBody: {
        query: 'KLineChart',
        search_depth: 'basic',
        chunks_per_source: 3,
        max_results: 3,
      },
      expectedSources: [
        { title: 'Tavily result', url: 'https://example.com/tavily', snippet: 'Tavily snippet' },
      ],
    },
    {
      name: 'TinyFish 免密钥 MCP 调用',
      descriptor: TINYFISH_WEB_SEARCH_PROVIDER,
      apiKey: undefined,
      response: () => sseResponse(textEnvelope(TINYFISH_RESULT)),
      expectedUrl: 'https://agent.tinyfish.ai/mcp',
      expectedHeaders: { 'X-TinyFish-Access-Mode': 'keyless' },
      expectedBody: {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'search', arguments: { query: 'KLineChart' } },
      },
      expectedSources: [
        { title: 'Tiny result', url: 'https://example.com/tiny', snippet: 'Tiny snippet' },
      ],
    },
    {
      name: 'DeepSeek 搜索使用 Bearer Key 与 summary 摘要',
      descriptor: DEEPSEEK_WEB_SEARCH_PROVIDER,
      apiKey: 'ds-key',
      response: () =>
        jsonResponse({
          type: 'text',
          results: [
            {
              title: 'DeepSeek result',
              url: 'https://example.com/deepseek',
              snippet: 'Short snippet',
              summary: 'Long summary for the model',
              content: '',
              date: '2026-06-01T08:00:00+08:00',
            },
          ],
        }),
      expectedUrl: 'https://api.deepseek.com/v1/tools/search',
      expectedHeaders: { Authorization: 'Bearer ds-key' },
      expectedBody: {
        type: 'text',
        query: 'KLineChart',
        count: 3,
        need_content: false,
      },
      expectedSources: [
        {
          title: 'DeepSeek result',
          url: 'https://example.com/deepseek',
          snippet: 'Long summary for the model',
          publishedAt: '2026-06-01T08:00:00+08:00',
        },
      ],
    },
  ]

  it.each(cases)('$name', async (testCase) => {
    const fetch = vi.fn(async () => testCase.response())
    const provider = testCase.descriptor.create({
      fetch,
      ...(testCase.apiKey === undefined ? {} : { apiKey: testCase.apiKey }),
    })

    await expect(provider.search({ query: 'KLineChart', limit: 3 }, searchContext)).resolves.toEqual(
      testCase.expectedSources,
    )
    expect(fetch).toHaveBeenCalledTimes(1)
    expectRequest(fetch, {
      url: testCase.expectedUrl,
      ...(testCase.expectedHeaders === undefined
        ? {}
        : { headers: testCase.expectedHeaders }),
      ...(testCase.expectedBody === undefined ? {} : { body: testCase.expectedBody }),
    })
  })

  it('TinyFish 带 Key 时先 initialize 握手再带会话调用', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        sseResponse(resultEnvelope({}), 200, { 'Mcp-Session-Id': 'session-1' }),
      )
      .mockResolvedValueOnce(new Response('', { status: 202 }))
      .mockResolvedValueOnce(sseResponse(textEnvelope(TINYFISH_RESULT)))
    const provider = TINYFISH_WEB_SEARCH_PROVIDER.create({ apiKey: 'tiny-key', fetch })

    await expect(provider.search({ query: 'KLineChart' }, searchContext)).resolves.toEqual([
      { title: 'Tiny result', url: 'https://example.com/tiny', snippet: 'Tiny snippet' },
    ])
    expect(fetch).toHaveBeenCalledTimes(3)
    const first = fetch.mock.calls[0]
    const second = fetch.mock.calls[1]
    const third = fetch.mock.calls[2]
    if (!first || !second || !third) throw new Error('Expected three TinyFish requests.')
    expect(new Headers(first[1]?.headers).get('X-API-Key')).toBe('tiny-key')
    expect(JSON.parse(String(first[1]?.body))).toMatchObject({ method: 'initialize' })
    expect(new Headers(second[1]?.headers).get('Mcp-Session-Id')).toBe('session-1')
    expect(JSON.parse(String(second[1]?.body))).toMatchObject({
      method: 'notifications/initialized',
    })
    expect(new Headers(third[1]?.headers).get('Mcp-Session-Id')).toBe('session-1')
  })

  it('DeepSeek 缺少 Key 时显式报未配置且不发请求', async () => {
    const fetch = vi.fn(async () => jsonResponse({}))
    const provider = DEEPSEEK_WEB_SEARCH_PROVIDER.create({ fetch })

    const failure = await rejectionOf(provider.search({ query: 'KLineChart' }, searchContext))
    if (!isAgentRuntimeError(failure)) throw new Error('Expected an AgentRuntimeError.')
    expect(failure.code).toBe('PROVIDER_NOT_CONFIGURED')
    expect(fetch).not.toHaveBeenCalled()
  })

  it.each(errorClassificationCases)('$name 映射为 $code', async (testCase) => {
    const provider = testCase.descriptor.create({
      fetch: async () => testCase.response(),
    })
    const failure = await rejectionOf(provider.search({ query: 'KLineChart' }, searchContext))
    if (!isAgentRuntimeError(failure)) throw new Error('Expected an AgentRuntimeError.')
    expect(failure.code).toBe(testCase.code)
    expect(failure.retryable).toBe(testCase.retryable)
    if (testCase.rawContains !== undefined) {
      expect(failure.raw).toContain(testCase.rawContains)
    }
  })

  it.each(malformedResponseCases)('$name 时报格式错误，不伪造结果', async (testCase) => {
    const provider = testCase.descriptor.create({
      fetch: async () => testCase.response(),
    })
    const failure = await rejectionOf(provider.search({ query: 'KLineChart' }, searchContext))
    if (!isAgentRuntimeError(failure)) throw new Error('Expected an AgentRuntimeError.')
    expect(failure).toMatchObject({
      code: 'PROVIDER_MALFORMED_RESPONSE',
      retryable: false,
    })
  })

  it('上游明确没有结果时返回空列表', async () => {
    const provider = EXA_WEB_SEARCH_PROVIDER.create({
      fetch: async () => sseResponse(textEnvelope('No results found.')),
    })
    await expect(provider.search({ query: 'KLineChart' }, searchContext)).resolves.toEqual([])
  })

  it('响应体超过上限时拒绝而不是完整读入', async () => {
    const provider = TAVILY_WEB_SEARCH_PROVIDER.create({
      fetch: async () =>
        new Response(JSON.stringify({ results: [], padding: 'x'.repeat(256 * 1024) })),
    })
    await expect(provider.search({ query: 'KLineChart' }, searchContext)).rejects.toMatchObject({
      code: AGENT_RUNTIME_ERROR_CODES.PAYLOAD_TOO_LARGE,
    })
  })
})

describe('createWebSearchTool', () => {
  const toolContext = createToolContext({
    sessionId: 'session-1',
    runId: 'run-1',
    toolCallId: 'tool-1',
  })

  it('把来源编号并返回引用标记', async () => {
    const search = vi.fn(async () => [
      { title: 'Result', url: 'https://example.com', snippet: 'Snippet' },
    ])
    const tool = createWebSearchTool({ search })

    const result = expectToolResult(await tool.execute({ query: 'example' }, toolContext))

    expect(search).toHaveBeenCalledWith(
      { query: 'example', limit: 5 },
      expect.objectContaining({
        signal: expect.any(AbortSignal),
        sessionId: 'session-1',
      }),
    )
    expect(result).toMatchObject({
      summary: 'Found 1 web results.',
      citations: [
        {
          id: 'web:tool-1:1',
          title: 'Result',
          url: 'https://example.com',
          snippet: 'Snippet',
        },
      ],
    })
    expect(JSON.parse(result.content)).toMatchObject({
      sources: [{ id: 'web:tool-1:1', title: 'Result' }],
      citationExamples: ['[[cite:web:tool-1:1]]'],
    })
  })

  it('已知错误走统一失败信封，正文与 failure 同源', async () => {
    const error = new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_RATE_LIMITED,
      'The web search provider is rate limited.',
      {
        retryable: false,
        recommendedAction: 'Wait before retrying, or switch to another provider.',
      },
    )
    const tool = createWebSearchTool({
      search: async () => {
        throw error
      },
    })

    const result = expectToolResult(await tool.execute({ query: 'example' }, toolContext))

    expect(result.failure).toEqual(error.toView())
    expect(JSON.parse(result.content)).toEqual({
      success: false,
      failure: error.toView(),
      stateChanged: false,
    })
    expect(result.summary).toBe(error.message)
  })

  it('未知异常直接上抛，不伪装成工具结果', async () => {
    const tool = createWebSearchTool({
      search: async () => {
        throw new Error('boom')
      },
    })

    await expect(tool.execute({ query: 'example' }, toolContext)).rejects.toThrowError('boom')
  })

  it('取消向上传播，不转成失败结果', async () => {
    const controller = new AbortController()
    controller.abort()
    const tool = createWebSearchTool({
      search: async () => {
        throw new Error('unreachable')
      },
    })

    await expect(
      tool.execute({ query: 'example' }, { ...toolContext, signal: controller.signal }),
    ).rejects.toThrowError(/abort/i)
  })
})
