// 验证网络搜索来源选择与“任意提供商”故障转移：会话偏好、冷却、错误分类且不隐式回退。
import { describe, expect, it, vi } from 'vitest'
import { WebSearchService } from '../impl/web-search-service.js'
import type { WebSearchRuntimeSettings, WebSearchSelection } from '../types.js'
import {
  fireCrawlSuccess,
  isAgentRuntimeError,
  jsonResponse,
  rejectionOf,
  searchContext,
  sseResponse,
  textEnvelope,
} from './web-search-fixtures.js'

/** 构造运行时设置快照。 */
function settings(
  selection: WebSearchSelection,
  credentials: WebSearchRuntimeSettings['credentials'] = [],
): WebSearchRuntimeSettings {
  return { selection, credentials }
}

/** 按 URL 前缀路由模拟响应的 fetch。 */
function routedFetch(routes: Record<string, () => Response>) {
  return vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    const entry = Object.entries(routes).find(([prefix]) => url.startsWith(prefix))
    if (!entry) throw new Error(`Unexpected fetch URL: ${url}`)
    return entry[1]()
  })
}

describe('WebSearchService', () => {
  it('固定选择只调用指定提供商，不可用时不回退到其它提供商', async () => {
    const fetch = routedFetch({
      'https://mcp.exa.ai/mcp': () => sseResponse(textEnvelope('No results found.')),
    })
    const service = new WebSearchService({
      fetch,
      readSettings: async () => settings({ kind: 'provider', providerId: 'exa' }),
    })

    await expect(service.search({ query: 'KLineChart' }, searchContext)).resolves.toEqual([])
    expect(fetch).toHaveBeenCalledTimes(1)

    const unavailable = new WebSearchService({
      fetch,
      readSettings: async () =>
        settings({ kind: 'provider', providerId: 'deepseek' }, []),
    })
    const failure = await rejectionOf(unavailable.search({ query: 'KLineChart' }, searchContext))
    if (!isAgentRuntimeError(failure)) throw new Error('Expected an AgentRuntimeError.')
    expect(failure.code).toBe('PROVIDER_NOT_CONFIGURED')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('固定选择遇到限流直接失败，不自动切换', async () => {
    const fetch = routedFetch({
      'https://mcp.exa.ai/mcp': () => jsonResponse({ error: 'rate limited' }, 429),
      'https://mcp.firecrawl.dev/v2/mcp': fireCrawlSuccess,
    })
    const service = new WebSearchService({
      fetch,
      readSettings: async () => settings({ kind: 'provider', providerId: 'exa' }),
    })

    const failure = await rejectionOf(service.search({ query: 'KLineChart' }, searchContext))
    if (!isAgentRuntimeError(failure)) throw new Error('Expected an AgentRuntimeError.')
    expect(failure.code).toBe('PROVIDER_RATE_LIMITED')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('任意提供商遇限流后切换，并在同一会话保持新提供商', async () => {
    const exaFetch = vi.fn(async () => jsonResponse({ error: 'rate limited' }, 429))
    const fireCrawlFetch = vi.fn(fireCrawlSuccess)
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('https://mcp.exa.ai/mcp')) return exaFetch()
      if (url.startsWith('https://mcp.firecrawl.dev/v2/mcp')) return fireCrawlFetch()
      throw new Error(`Unexpected fetch URL: ${url}`)
    })
    const service = new WebSearchService({
      fetch,
      readSettings: async () => settings({ kind: 'any' }),
      now: () => 0,
      random: () => 0,
    })

    const first = await service.search({ query: 'KLineChart' }, searchContext)
    expect(first.map((source) => source.url)).toEqual(['https://example.com/fire'])
    expect(exaFetch).toHaveBeenCalledTimes(1)
    expect(fireCrawlFetch).toHaveBeenCalledTimes(1)

    await service.search({ query: 'KLineChart again' }, searchContext)
    expect(exaFetch).toHaveBeenCalledTimes(1)
    expect(fireCrawlFetch).toHaveBeenCalledTimes(2)
  })

  it.each([
    [429, 60_000],
    [402, 15 * 60_000],
  ] as const)('任意提供商对 HTTP %i 冷却 %i 毫秒后再恢复候选', async (status, cooldown) => {
    let now = 0
    const exaFetch = vi.fn(async () => jsonResponse({ error: 'rate limited' }, status))
    const fireCrawlFetch = vi.fn(fireCrawlSuccess)
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('https://mcp.exa.ai/mcp')) return exaFetch()
      if (url.startsWith('https://mcp.firecrawl.dev/v2/mcp')) return fireCrawlFetch()
      throw new Error(`Unexpected fetch URL: ${url}`)
    })
    const service = new WebSearchService({
      fetch,
      readSettings: async () => settings({ kind: 'any' }),
      now: () => now,
      random: () => 0,
    })

    await service.search({ query: 'first' }, searchContext)
    expect(exaFetch).toHaveBeenCalledTimes(1)

    now = cooldown - 1
    await service.search({ query: 'second' }, { ...searchContext, sessionId: 'session-2' })
    expect(exaFetch).toHaveBeenCalledTimes(1)

    now = cooldown
    await service.search({ query: 'third' }, { ...searchContext, sessionId: 'session-3' })
    expect(exaFetch).toHaveBeenCalledTimes(2)
  })

  it('鉴权错误不触发切换，直接暴露给调用方', async () => {
    const fetch = routedFetch({
      'https://mcp.exa.ai/mcp': () => jsonResponse({ error: 'unauthorized' }, 401),
      'https://mcp.firecrawl.dev/v2/mcp': fireCrawlSuccess,
    })
    const service = new WebSearchService({
      fetch,
      readSettings: async () => settings({ kind: 'any' }),
      now: () => 0,
      random: () => 0,
    })

    const failure = await rejectionOf(service.search({ query: 'KLineChart' }, searchContext))
    if (!isAgentRuntimeError(failure)) throw new Error('Expected an AgentRuntimeError.')
    expect(failure.code).toBe('PROVIDER_AUTHENTICATION')
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('任意提供商只在 DeepSeek 保存 Key 后把它纳入候选', async () => {
    const deepSeekFetch = vi.fn(async () =>
      jsonResponse({
        type: 'text',
        results: [
          {
            title: 'DeepSeek result',
            url: 'https://example.com/deepseek',
            snippet: 'Short',
            summary: 'Summary',
            content: '',
            date: null,
          },
        ],
      }),
    )
    const tinyFishFetch = vi.fn(async () =>
      sseResponse(
        textEnvelope(
          JSON.stringify({
            results: [
              { url: 'https://example.com/tiny', title: 'Tiny result', snippet: 'Tiny' },
            ],
          }),
        ),
      ),
    )
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.startsWith('https://agent.tinyfish.ai/mcp')) return tinyFishFetch()
      if (url.startsWith('https://api.deepseek.com/v1/tools/search')) return deepSeekFetch()
      throw new Error(`Unexpected fetch URL: ${url}`)
    })
    const withoutKey = new WebSearchService({
      fetch,
      readSettings: async () => settings({ kind: 'any' }),
      now: () => 0,
      random: () => 0.99,
    })
    await withoutKey.search({ query: 'KLineChart' }, searchContext)
    expect(tinyFishFetch).toHaveBeenCalledTimes(1)
    expect(deepSeekFetch).not.toHaveBeenCalled()

    const withKey = new WebSearchService({
      fetch,
      readSettings: async () =>
        settings({ kind: 'any' }, [{ id: 'deepseek', apiKey: 'ds-key' }]),
      now: () => 0,
      random: () => 0.99,
    })
    await withKey.search({ query: 'KLineChart' }, searchContext)
    expect(deepSeekFetch).toHaveBeenCalledTimes(1)
  })
})
