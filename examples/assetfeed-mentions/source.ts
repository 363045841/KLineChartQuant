/**
 * AssetFeed 每日提及量数据源示例：一根日线即当天提及某币种的帖子数，
 * 用于在对比模式下与 K 线叠加观察。提及量不是价格。
 *
 * API 文档：https://assetfeed.com/market-data/api?utm_source=github&utm_medium=pr&utm_campaign=integrations&utm_content=KLineChartQuant
 */
import type { DataSourceInstrument, MarketDataSource } from '@363045841yyt/klinechart'

const DEFAULT_BASE_URL = 'https://api.assetfeed.com/api/v2'

/** 数据源 id，同时用于构造品种引用。 */
export const ASSETFEED_SOURCE_ID = 'assetfeed-mentions'

/** `slug` 是 AssetFeed 的 identifier，`ticker` 只用于展示与搜索。 */
export interface MentionCoin {
  readonly slug: string
  readonly ticker: string
}

export interface AssetFeedMentionsOptions {
  /** 在 Node 中从环境变量 ASSETFEED_API_KEY 读取；由代理注入鉴权头时省略。 */
  readonly apiKey?: string
  /** 浏览器中指向自己的代理，避免 Key 进入前端产物。 */
  readonly baseUrl?: string
  readonly coins?: ReadonlyArray<MentionCoin>
  /** 取最近几天，默认 7。序列可能滞后，最新一点可早到前天。 */
  readonly days?: 3 | 7 | 14 | 30 | 90 | 180 | 365
  readonly fetch?: typeof fetch
}

const DEFAULT_COINS: ReadonlyArray<MentionCoin> = [{ slug: 'bitcoin', ticker: 'BTC' }]

/** 判断值是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/**
 * 把一个序列点转成 K 线；时间戳取当日 00:00 UTC，与 Binance 日线对齐。
 * value 为 null 表示没有数据，返回空数组而不是补 0。
 */
function toBars(point: unknown) {
  if (isRecord(point) && typeof point.date === 'string') {
    const { date, value } = point
    const timestamp = Date.parse(`${date}T00:00:00Z`)
    if (Number.isFinite(timestamp)) {
      if (value === null) return []
      if (typeof value === 'number' && Number.isFinite(value) && value >= 0)
        return [{ timestamp, open: value, high: value, low: value, close: value }]
    }
  }
  throw new Error('AssetFeed returned an invalid series point')
}

/** 创建可交给 `host.registerDataSource` 的提及量数据源。 */
export function createAssetFeedMentionsSource(options: AssetFeedMentionsOptions): MarketDataSource {
  const { apiKey, coins = DEFAULT_COINS, days = 7 } = options
  if (!apiKey && !options.baseUrl)
    throw new Error('Set apiKey (ASSETFEED_API_KEY) or a baseUrl that adds it')
  const baseUrl = options.baseUrl ?? DEFAULT_BASE_URL

  const instruments: DataSourceInstrument[] = coins.map(({ slug, ticker }) => ({
    id: slug,
    // 后缀避免按代码自动路由时与价格品种混淆。
    symbol: `${ticker}.MENTIONS`,
    name: `${ticker} daily mentions (AssetFeed)`,
    instrumentType: 'index',
    exchange: 'AssetFeed',
    // 7x24、UTC 日界。
    marketModelId: 'BINANCE_SPOT',
    timezone: 'UTC',
    capabilities: {
      bars: { periods: ['D'], adjustments: ['none'] },
      tradingCalendar: false,
      timeShare: false,
    },
  }))

  return {
    id: ASSETFEED_SOURCE_ID,
    name: 'AssetFeed mentions',
    capabilities: {
      instrumentTypes: ['index'],
      bars: { periods: ['D'], adjustments: ['none'] },
    },
    instruments: {
      async search({ keyword, limit, instrumentTypes }) {
        if (instrumentTypes && !instrumentTypes.includes('index')) return []
        const needle = keyword.trim().toLowerCase()
        return instruments
          .filter((item) => `${item.symbol} ${item.name} ${item.id}`.toLowerCase().includes(needle))
          .slice(0, limit)
      },
      async resolve(id) {
        const instrument = instruments.find((item) => item.id === id)
        if (!instrument) throw new Error(`Unknown AssetFeed instrument: ${id}`)
        return instrument
      },
    },
    bars: {
      async fetch({ instrument, limit, beforeTimestamp, signal }) {
        const query = new URLSearchParams({
          class: 'crypto',
          identifier: instrument.id,
          kind: 'mentions',
          days: String(days),
        })
        const request = options.fetch ?? fetch
        const response = await request(`${baseUrl}/get_chart_data?${query}`, {
          headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
          signal,
        })
        const body: unknown = await response.json().catch(() => null)
        if (!response.ok || !isRecord(body) || body.success !== true) {
          const error = isRecord(body) && isRecord(body.error) ? body.error.message : undefined
          throw new Error(
            `AssetFeed request failed (HTTP ${response.status})${error ? `: ${error}` : ''}`,
          )
        }
        const series = isRecord(body.data) ? body.data.series : undefined
        if (!Array.isArray(series)) throw new Error('AssetFeed returned no series')
        const bars = series
          .flatMap(toBars)
          .filter((bar) => beforeTimestamp === undefined || bar.timestamp < beforeTimestamp)
          .sort((a, b) => a.timestamp - b.timestamp)
          .slice(-limit)
        // 接口只按“最近 N 天”取数，没有更早的分页。
        return { bars, olderData: 'exhausted' }
      },
    },
  }
}
