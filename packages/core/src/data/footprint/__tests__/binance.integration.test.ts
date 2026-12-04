/** 真实 Connector 验收：足迹桶按档位聚合后，成交额应与同一根 K 线一致。 */
import { DataSource } from '@363045841yyt/klinechart-plot-contracts'
import { expect, it } from 'vitest'
import { MarketDataProviderRegistry } from '../../provider/registry.js'
import { installBuiltinProviders } from '../../provider/impl/sources/index.js'
import { unavailableEventStream } from '../../stream/__tests__/helpers/eventStreamKit.js'

const registry = new MarketDataProviderRegistry()
installBuiltinProviders(registry, {
  fetchImpl: (input, init) => globalThis.fetch(input, init),
  openEventStream: unavailableEventStream,
})

it.skipIf(!process.env.BINANCE_CONNECTOR_TEST_URL)(
  'aggregates footprint turnover to the same closed candle',
  async () => {
    registry.setConfig('binance', { baseUrl: process.env.BINANCE_CONNECTOR_TEST_URL })
    const provider = registry.getRequired(DataSource.binance)
    if (!provider.catalog || !provider.bars || !provider.footprint) {
      throw new Error('Binance footprint capability missing')
    }
    const signal = AbortSignal.timeout(60_000)
    const instruments = await provider.catalog.search({ keyword: 'BTCUSDT', limit: 10, signal })
    const instrument = instruments.find((item) => item.symbol === 'BTCUSDT')
    if (!instrument) throw new Error('BTCUSDT absent from actual Binance directory')

    const bars = await provider.bars.fetch({
      instrument,
      period: '1',
      adjustment: 'none',
      barAggregation: 'original',
      limit: 2,
      signal,
    })
    const first = bars.data[0]
    const next = bars.data[1]
    if (!first || !next) throw new Error('Missing actual candle boundary')

    const series = await provider.footprint.fetch({
      instrument,
      // 一根 BTC 1m K 线的价格区间约 $100，$10 档位足够验证聚合与口径。
      rowSize: '10',
      ranges: [{ from: first.timestamp, to: next.timestamp }],
      signal,
    })
    const bar = series.bars[0]
    if (!bar || bar.cells.length === 0) throw new Error('Footprint bar missing')

    const turnover = bar.cells.reduce(
      (sum, cell) => sum + Number(cell.bidTurnover) + Number(cell.askTurnover),
      0,
    )
    expect(series.rowSize).toBe('10')
    expect(turnover).toBeGreaterThan(0)
    // K 线成交额是浮点近似，足迹使用定点累计；允许千分之一误差。
    expect(Math.abs(turnover - (first.turnover ?? 0)) / Math.max(turnover, 1)).toBeLessThan(0.001)
  },
)
