// 本文件实现 DeepSeek 网络搜索供应商：官方 Search API，独立 API Key 按成功请求计费。
import type {
  WebSearchContext,
  WebSearchProvider,
  WebSearchProviderDescriptor,
  WebSearchProviderOptions,
  WebSearchRequest,
  WebSearchSource,
} from '../types.js'
import { DEFAULT_WEB_SEARCH_LIMIT } from '../types.js'
import {
  isRecord,
  webSearchMalformed,
  webSearchMissingApiKey,
} from './web-search-failure.js'
import { parseJsonRecord, sendSearchHttpRequest } from './web-search-http.js'

/** 提供商展示名。 */
const PROVIDER_NAME = 'DeepSeek'
const DEEPSEEK_SEARCH_URL = 'https://api.deepseek.com/v1/tools/search'

/** DeepSeek 网络搜索提供商注册描述符。 */
export const DEEPSEEK_WEB_SEARCH_PROVIDER = {
  id: 'deepseek',
  name: PROVIDER_NAME,
  apiKeyUrl: 'https://platform.deepseek.com/api_keys',
  apiKeyRequired: true,
  create: createDeepSeekWebSearchProvider,
} satisfies WebSearchProviderDescriptor

/**
 * 解析 DeepSeek 的结构化搜索结果并标准化来源。
 *
 * @param text 响应文本
 * @returns 标准化搜索来源
 */
function parseSources(text: string): WebSearchSource[] {
  const payload = parseJsonRecord(PROVIDER_NAME, text)
  if (payload.type !== 'text') {
    throw webSearchMalformed(PROVIDER_NAME, 'the result is not a text search response.')
  }
  if (!Array.isArray(payload.results)) {
    throw webSearchMalformed(PROVIDER_NAME, 'the result has no results list.')
  }
  return payload.results.map((item) => {
    if (
      !isRecord(item) ||
      typeof item.title !== 'string' ||
      typeof item.url !== 'string' ||
      item.url.length === 0 ||
      typeof item.snippet !== 'string' ||
      typeof item.summary !== 'string'
    ) {
      throw webSearchMalformed(PROVIDER_NAME, 'a result item is missing title, URL, or summary.')
    }
    const publishedAt = typeof item.date === 'string' && item.date.length > 0 ? item.date : undefined
    return {
      title: item.title.trim().length > 0 ? item.title : item.url,
      url: item.url,
      snippet: item.summary.length > 0 ? item.summary : item.snippet,
      ...(publishedAt === undefined ? {} : { publishedAt }),
    }
  })
}

/**
 * 创建 DeepSeek 网络搜索供应商。
 *
 * @param options API Key 与 fetch 注入
 * @returns 只负责一次搜索请求的供应商
 */
export function createDeepSeekWebSearchProvider(
  options: WebSearchProviderOptions,
): WebSearchProvider {
  const apiKey = options.apiKey?.trim() ?? ''
  const hasApiKey = apiKey.length > 0

  return {
    async search(
      request: WebSearchRequest,
      context: WebSearchContext,
    ): Promise<readonly WebSearchSource[]> {
      if (!hasApiKey) throw webSearchMissingApiKey(PROVIDER_NAME)
      const response = await sendSearchHttpRequest({
        providerName: PROVIDER_NAME,
        hasApiKey,
        fetch: options.fetch,
        signal: context.signal,
        url: DEEPSEEK_SEARCH_URL,
        headers: {
          Accept: 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          type: 'text',
          query: request.query,
          count: request.limit ?? DEFAULT_WEB_SEARCH_LIMIT,
          need_content: false,
        }),
      })
      return parseSources(response.text)
    },
  }
}
