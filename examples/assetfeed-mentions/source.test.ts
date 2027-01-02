/** AssetFeed 提及量数据源示例的测试；接口响应全部为 mock。 */
import { describe, expect, it, vi } from 'vitest'
import { createAssetFeedMentionsSource } from './source'

const day = (date: string) => Date.parse(`${date}T00:00:00Z`)

/** 相对今天（UTC）往前数 n 天的日期。 */
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)

/** 构造一个固定返回指定响应的 fetch 替身。 */
function mockFetch(body: unknown, status = 200) {
  return vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))
}

const seriesBody = (series: unknown) => ({ success: true, data: { series }, meta: null })

/** 经公开接口拉取一页 bitcoin 日线。 */
async function fetchBars(
  request: typeof fetch,
  page: { limit?: number; beforeTimestamp?: number } = {},
) {
  const source = createAssetFeedMentionsSource({ apiKey: 'test-key', fetch: request })
  const signal = new AbortController().signal
  return source.bars!.fetch({
    instrument: await source.instruments!.resolve('bitcoin', signal),
    period: 'D',
    adjustment: 'none',
    aggregation: 'original',
    limit: 100,
    signal,
    ...page,
  })
}

describe('AssetFeed mentions source', () => {
  it('requests the daily mentions series with a bearer key', async () => {
    const request = mockFetch(seriesBody([]))
    await fetchBars(request)
    expect(request).toHaveBeenCalledWith(
      'https://api.assetfeed.com/api/v2/get_chart_data?class=crypto&identifier=bitcoin&kind=mentions&days=7',
      expect.objectContaining({ headers: { Authorization: 'Bearer test-key' } }),
    )
  })

  it('serves the seven days that arrived, ending before yesterday', async () => {
    // 滞后数据：最新一点是前天。
    const dates = [8, 7, 6, 5, 4, 3, 2].map(daysAgo)
    const request = mockFetch(seriesBody(dates.map((date, i) => ({ date, value: 100 + i }))))
    const page = await fetchBars(request)
    expect(request.mock.calls[0]?.[0]).toContain('&days=7')
    expect(page.bars.map((bar) => bar.timestamp)).toEqual(dates.map(day))
    expect(page.bars.at(-1)?.timestamp).toBeLessThan(day(daysAgo(1)))
    expect(page.olderData).toBe('exhausted')
  })

  it('turns each day into a flat UTC bar, keeps zeros and skips nulls', async () => {
    const page = await fetchBars(
      mockFetch(
        seriesBody([
          { date: '2026-12-10', value: 0 },
          { date: '2026-12-08', value: 1184 },
          { date: '2026-12-09', value: null },
        ]),
      ),
    )
    expect(page).toEqual({
      olderData: 'exhausted',
      bars: [
        { timestamp: day('2026-12-08'), open: 1184, high: 1184, low: 1184, close: 1184 },
        { timestamp: day('2026-12-10'), open: 0, high: 0, low: 0, close: 0 },
      ],
    })
  })

  it('honours the exclusive cursor and the page limit', async () => {
    const series = ['2026-12-08', '2026-12-09', '2026-12-10'].map((date) => ({ date, value: 1 }))
    const page = await fetchBars(mockFetch(seriesBody(series)), {
      limit: 1,
      beforeTimestamp: day('2026-12-10'),
    })
    expect(page.bars.map((bar) => bar.timestamp)).toEqual([day('2026-12-09')])
  })

  it.each([
    [
      'API error',
      { success: false, error: { code: 'x', message: 'Quota reached' } },
      429,
      'HTTP 429): Quota reached',
    ],
    ['missing series', { success: true, data: {} }, 200, 'no series'],
    ['bad date', seriesBody([{ date: 'today', value: 1 }]), 200, 'invalid series point'],
    ['bad value', seriesBody([{ date: '2026-12-08', value: '12' }]), 200, 'invalid series point'],
  ])('fails loudly on %s', async (_name, body, status, message) => {
    await expect(fetchBars(mockFetch(body, status))).rejects.toThrow(message)
  })

  it('finds the coin by ticker and needs a key or a proxy', async () => {
    const source = createAssetFeedMentionsSource({ baseUrl: '/assetfeed' })
    const found = await source.instruments!.search({ keyword: 'btc', limit: 5 })
    expect(found.map((item) => item.symbol)).toEqual(['BTC.MENTIONS'])
    expect(() => createAssetFeedMentionsSource({})).toThrow('ASSETFEED_API_KEY')
  })
})
