/** 无图表指标读取：复用共享运行时、释放行情租约并投影为表格视图。 */

import { ShapeSize } from '@363045841yyt/klinechart-plot-contracts'
import { afterEach, describe, expect, it } from 'vitest'
import { seriesSelectionKey } from '@/data/buffer/seriesSelection.js'
import { createMarketDataHost } from '@/data/management/context.js'
import {
  createDataSourceFixture,
  createMockMarketDataProvider,
} from '@/data/provider/__tests__/helpers/providerTestKit.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'
import { ORIGINAL_BAR_AGGREGATION } from '@/data/provider/types.js'
import { resolveBarsSelection } from '@/data/service/index.js'
import { registerPlotIndicatorFixture } from '@/engine/indicators/__tests__/helpers/plotIndicatorTestKit.js'
import { createDefinitionRegistry } from '@/engine/indicators/registry/impl/createDefinitionRegistry.js'
import type { DefinitionRegistry } from '@/engine/indicators/registry/types.js'
import { createMarketRuntime } from '@/engine/runtime/impl/createMarketRuntime.js'
import type { MarketRuntime } from '@/engine/runtime/types.js'
import { INDICATOR_SERIES_ERROR_CODES } from '@/errors.js'
import { systemClock } from '@/foundation/utils/clock.js'
import { createIndicatorSeriesReader } from '../impl/createSeriesReader.js'
import type { IndicatorSeriesReader } from '../types.js'

const BARS = [1, 2, 3].map((close) => ({
  timestamp: close * 86_400_000,
  open: close,
  high: close,
  low: close,
  close,
}))
const SPEC = (instrument: InstrumentDescriptor) => ({
  instrument,
  period: 'daily',
  adjust: 'none',
})

let runtime: MarketRuntime | null = null
let definitions: DefinitionRegistry | null = null

afterEach(() => {
  runtime?.dispose()
  runtime = null
  definitions?.dispose()
  definitions = null
})

/** 装配共享运行时、夹具数据源与一个产出折线的指标。 */
async function setup(bars = BARS): Promise<{
  reader: IndicatorSeriesReader
  runtime: MarketRuntime
  instrument: InstrumentDescriptor
  streams: ReadonlySet<unknown>
}> {
  const fixture = createDataSourceFixture(bars, true)
  const market = createMarketDataHost()
  market.registerDataSource(fixture.source)
  definitions = createDefinitionRegistry()
  registerPlotIndicatorFixture(definitions, {
    name: 'Probe',
    category: 'sub',
    compute: (data) => ({
      plots: [
        {
          kind: 'line',
          id: 'close',
          label: 'CLOSE',
          data: data.map((bar) => ({ value: bar.close, color: '#fff' })),
          visible: true,
          offset: 0,
          size: ShapeSize.auto,
          dash: [],
        },
      ],
      fills: [],
    }),
  })
  runtime = createMarketRuntime({ market, definitions, clock: systemClock })
  const instrument = await market.resolveInstrument('test', 'A')
  return {
    reader: createIndicatorSeriesReader({ runtime }),
    runtime,
    instrument,
    streams: fixture.streams,
  }
}

describe('createIndicatorSeriesReader', () => {
  it('reads one series through the shared runtime and releases the lease', async () => {
    const { reader, runtime, instrument, streams } = await setup()
    const result = await reader.read(
      { spec: SPEC(instrument), definitionId: 'Probe', bars: 3, limit: 10 },
      new AbortController().signal,
    )
    expect(result.instrument.id).toBe('A')
    expect(result.period).toBe('daily')
    expect(result.timezone).toBe('Asia/Shanghai')
    expect(result.view.series.columns).toEqual([{ id: 'close', label: 'CLOSE', kind: 'line' }])
    expect(result.view.series.rows.map((row) => row.slice(0, 3))).toEqual([
      [0, '1970-01-02', 1],
      [1, '1970-01-03', 2],
      [2, '1970-01-04', 3],
    ])
    // 一次性读取不建立实时连接，读完即释放计算行情身份。
    expect(streams.size).toBe(0)
    const feed = seriesSelectionKey(
      resolveBarsSelection(SPEC(instrument), ORIGINAL_BAR_AGGREGATION),
    )
    expect(runtime.calculation.readDataRevision(feed)).toBeUndefined()
  })

  it('rejects an unregistered indicator before reading market data', async () => {
    const { reader, instrument, streams } = await setup()
    await expect(
      reader.read(
        { spec: SPEC(instrument), definitionId: 'missing' },
        new AbortController().signal,
      ),
    ).rejects.toMatchObject({ code: INDICATOR_SERIES_ERROR_CODES.INDICATOR_NOT_REGISTERED })
    expect(streams.size).toBe(0)
  })

  it('reports no data instead of submitting an empty feed', async () => {
    const { reader, instrument } = await setup([])
    await expect(
      reader.read({ spec: SPEC(instrument), definitionId: 'Probe' }, new AbortController().signal),
    ).rejects.toMatchObject({ code: INDICATOR_SERIES_ERROR_CODES.NO_DATA })
  })

  it('surfaces the upstream reason when no history arrives', async () => {
    const market = createMarketDataHost()
    market.registry.register(
      createMockMarketDataProvider({
        source: 'broken',
        fetchBars: async () => {
          throw new Error('upstream down')
        },
      }),
    )
    definitions = createDefinitionRegistry()
    registerPlotIndicatorFixture(definitions, {
      name: 'Probe',
      category: 'sub',
      compute: () => ({ plots: [], fills: [] }),
    })
    runtime = createMarketRuntime({ market, definitions, clock: systemClock })
    const instrument: InstrumentDescriptor = {
      id: 'broken:1',
      source: 'broken',
      symbol: 'X',
      name: 'X',
      instrumentType: 'stock',
      exchange: 'TEST',
      sessionId: 'CN',
      capabilities: { bars: { periods: ['daily'], adjustments: ['none'] } },
    }
    const error = await createIndicatorSeriesReader({ runtime })
      .read({ spec: SPEC(instrument), definitionId: 'Probe' }, new AbortController().signal)
      .catch((reason: unknown) => reason)
    expect(error).toMatchObject({ code: 'FETCH_FAILED' })
    expect(error instanceof Error ? error.message : '').toContain('upstream down')
  })

  it.each([
    ['bars', 0],
    ['limit', -1],
  ])('rejects a non-positive %s', async (field, value) => {
    const { reader, instrument } = await setup()
    await expect(
      reader.read(
        { spec: SPEC(instrument), definitionId: 'Probe', [field]: value },
        new AbortController().signal,
      ),
    ).rejects.toBeInstanceOf(TypeError)
  })
})
