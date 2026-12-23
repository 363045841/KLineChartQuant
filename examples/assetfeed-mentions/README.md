# Daily mention counts as a `MarketDataSource`

A small host-side data source where one daily bar is the number of posts that
mentioned a coin that day, taken from the
[AssetFeed API](https://assetfeed.com/market-data/api?utm_source=github&utm_medium=pr&utm_campaign=integrations&utm_content=KLineChartQuant). Add it as a comparison
symbol to see the mention line over the candles. It is a count, not a price, and
not a trading signal.

It lives entirely outside the core: copy `source.ts` into your app.

## Wire it up

The workbench runs in the browser, so keep the key on the server side. With a
Vite dev server, a proxy can add it:

```ts
// vite.config.ts
server: {
  proxy: {
    '/assetfeed': {
      target: 'https://api.assetfeed.com',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/assetfeed/, '/api/v2'),
      headers: { Authorization: `Bearer ${process.env.ASSETFEED_API_KEY}` },
    },
  },
},
```

Anyone who can reach that dev server can use the proxy, so keep it on
`localhost`.

```ts
import { createMarketDataHost } from '@363045841yyt/klinechart'
import { createAssetFeedMentionsSource } from './source'

const host = createMarketDataHost()
host.registerDataSource(
  createAssetFeedMentionsSource({
    baseUrl: '/assetfeed',
    coins: [{ slug: 'bitcoin', ticker: 'BTC' }],
  }),
)
```

Register your candle source on the same host, open a daily BTC chart, then add
`BTC.MENTIONS` as a comparison symbol.

In Node, pass `apiKey: process.env.ASSETFEED_API_KEY` instead of `baseUrl`.

## What to expect

- **A short, daily series.** The source asks for the last 7 days and there is no
  paging further back, so the line covers about a week.
- **Late data.** The newest point can be the day before yesterday. Do not expect
  today or yesterday: the line ends at the latest date that arrived, before the
  latest candles.
- **Same day boundary.** Comparison matches bars by timestamp. Each count is
  stamped 00:00 UTC, which lines up with Binance daily candles. Candles stamped
  at another time, such as stock sessions, will not match, so this source is
  crypto only.
- **The line is relative.** Like any comparison symbol it shows change from its
  own first visible point, drawn from the close of the first visible candle, on
  the price axis. Zoom in to the recent candles to read it. Counts can jump several times over, and
  the axis stretches to fit them. The volume pane stays with the candles.
- **Gaps.** A day with no value, or with zero mentions, leaves a gap in the line.

## Test

```bash
pnpm exec vitest run examples/assetfeed-mentions
```

The responses are mocked, no key needed.
