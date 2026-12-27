### 1. Install

The product is one package. `vue` is the only peer dependency; the chart engine, Agent runtime, script engine, editor page, Web Workers, public types, stylesheet, and license notices are all inside the tarball.

```bash
pnpm add @363045841yyt/klinechart vue
# npm install @363045841yyt/klinechart vue
# yarn add @363045841yyt/klinechart vue
```

No `@363045841yyt/klinechart-*` internal package is published or needs to be installed. While v0.11 is in alpha, install the `alpha` dist-tag (`pnpm add @363045841yyt/klinechart@alpha vue`) or pin an exact version.

Import the product stylesheet once in your app entry:

```ts
import '@363045841yyt/klinechart/style.css'
```

### 2. Mount the workbench

```vue
<script setup lang="ts">
import { createPersistedMarketDataHost, KlineWorkbench, provideBrowserAppRuntime } from '@363045841yyt/klinechart'
import { onScopeDispose } from 'vue'

const host = createPersistedMarketDataHost()
provideBrowserAppRuntime(host.context, true, console.error)
onScopeDispose(host.dispose)
</script>

<template>
  <div style="height: 700px">
    <KlineWorkbench />
  </div>
</template>
```

The workbench fills its container (`width/height: 100%`), so the host element must have an explicit size.

- The application root calls `provideBrowserAppRuntime` once. Its second argument controls whether to start the script service. A workbench can hide its script editor and Agent panel with the `scripts` and `agent` props.
- `chart` forwards chart configuration (axes, toolbar, `settings.theme`, `settings.rendererBackend`, …).
- `initialAgentPanelOpen` controls whether the Agent drawer starts open.
- Builtin script indicators are prepared before the chart mounts; the editor page and its language service load only when the editor is opened.
- Advanced Agent APIs live in the same package at `@363045841yyt/klinechart/agent`.

### 3. Provide market data

The chart never accepts a bar array. Implement `MarketDataSource`, register it on a host you own, and pass that host to the workbench.

<details>
<summary>Full MarketDataSource example</summary>

```ts
import {
  InstrumentType,
  KLineAdjustment,
  KLinePeriod,
  createMarketDataHost,
  type DataSourceInstrument,
  type HistoryRequest,
  type MarketDataSource,
  type StreamTransport,
} from '@363045841yyt/klinechart'

// `api` and `toInstrument` are your backend adapter and payload mapping (HTTP, WebSocket, file reader, database, …).
const instrument: DataSourceInstrument = {
  id: 'BTCUSDT',
  symbol: 'BTCUSDT',
  name: 'Bitcoin / USDT',
  exchange: 'BINANCE',
  instrumentType: InstrumentType.Crypto,
  timezone: 'UTC',
  capabilities: {
    bars: { periods: [KLinePeriod.Min1, KLinePeriod.Daily], adjustments: [KLineAdjustment.None] },
  },
}

const source: MarketDataSource = {
  id: 'binance',
  name: 'Binance Spot',
  capabilities: {
    instrumentTypes: [InstrumentType.Crypto],
    bars: { periods: [KLinePeriod.Min1, KLinePeriod.Daily], adjustments: [KLineAdjustment.None] },
  },
  instruments: {
    // Powers the symbol picker and instrument switching.
    async search(query) {
      const matches = await api.searchSymbols(query.keyword, query.limit, query.signal)
      return matches.map(toInstrument)
    },
    // Resolves the stable id back to identity and capabilities.
    async resolve(id, signal) {
      return toInstrument(await api.getSymbol(id, signal))
    },
  },
  bars: {
    // History pages: `beforeTimestamp` is an exclusive upper bound, omitted means the newest page.
    async fetch(request: HistoryRequest) {
      const page = await api.getKlines({
        symbol: request.instrument.id,
        period: request.period,
        before: request.beforeTimestamp,
        limit: request.limit,
        signal: request.signal,
      })
      return { bars: page.bars, olderData: page.olderData }
    },
  },
  // Optional live channels: each key is a channel; a missing key means unsupported.
  streams: {
    // A one-shot transport; the chart owns connect and reconnect.
    bars(request, handlers): StreamTransport {
      let seq = 0
      const socket = api.subscribeBars(request.instrumentIds, request.period, {
        onBar: (instrumentId, bar, state) =>
          handlers.onFrame({
            type: 'bar',
            seq: seq++,
            ts: Date.now(),
            instrumentId,
            state,
            bar,
          }),
        onSnapshot: (instrumentId, bars) =>
          handlers.onFrame({ type: 'snapshot', seq: seq++, ts: Date.now(), instrumentId, bars }),
        onClose: (message) => handlers.onClose({ retryable: true, message }),
      })
      return {
        open() {
          handlers.onOpen()
        },
        close() {
          socket.close()
        },
      }
    },
  },
}
```

</details>

After implementing the source, create a host and register it:

```ts
import { createMarketDataHost } from '@363045841yyt/klinechart'

const host = createMarketDataHost()
const unregister = host.registerDataSource(source)
```

Provide the registered host at the application root and pass the selected instrument to the workbench:

```vue
<script setup lang="ts">
import { KlineWorkbench, provideBrowserAppRuntime } from '@363045841yyt/klinechart'

provideBrowserAppRuntime(host, true, console.error)
const instrument = { source: 'binance', id: 'BTCUSDT' }
</script>

<template>
  <div style="height: 700px">
    <KlineWorkbench
      :instrument="instrument"
      period="D"
    />
  </div>
</template>
```

<details>
<summary>Data contract details</summary>

- `bars.fetch` returns `{ bars, olderData }`. Bars are UTC-millisecond OHLCV entries in ascending order; `beforeTimestamp` is an exclusive bound and `limit` is the requested page size.
- `olderData` is `available`, `exhausted`, or `unknown`. Declare it explicitly — an empty array is not a substitute for “no more history”.
- `streams.bars(request, handlers)` is a one-shot transport: `open` / `close` plus `onOpen` / `onFrame` / `onClose`. The chart owns connect, reconnect and liveness; the source never implements retry.
- Frames follow V1.1: `hello / snapshot / bar / quote / status / ping / error`, one envelope `{ type, seq, ts }`; delta frames carry `state: 'forming' | 'closed'` and never rely on paired arrival.
- Live K-line capability is determined by whether `streams.bars` exists; `capabilities` does not repeat it.
- `instrument` and `period` are controlled props: change them to switch the series.
- The host belongs to your app. `unregister()` removes one source and `host.dispose()` releases everything; unmounting the workbench does not dispose the host.
- For local development without a backend, register the built-in mock instead: `host.registerDataSource(createMockDataSource())` (MOCK). The default context already contains it, so do not register it twice.

</details>

The complete contract, including footprint, time-share, and trading-calendar interfaces, is documented in the [data source API]({{root}}docs/market-data/data-source-api.md).

### License

The complete product includes AGPL-3.0-or-later script modules and is distributed under AGPL-3.0-or-later. Individual Apache-2.0 modules retain their original licenses; module and third-party notices ship with the package.
