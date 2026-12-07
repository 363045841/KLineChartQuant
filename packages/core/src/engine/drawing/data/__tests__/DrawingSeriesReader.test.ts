/**
 * 数据型绘图读取器：能力解析、共享 buffer 切片与窗口去重。
 *
 * 用例只注入假序列，不访问真实行情服务。
 */

import type { DataChange, LoadedTimeRange } from '@/data/buffer/types.js'
import { DATA_CHANGE_KINDS } from '@/data/buffer/types.js'
import type { BarsOptions, BarsSeries } from '@/data/service/index.js'
import type { InstrumentDescriptor, OlderDataStatus } from '@/data/provider/types.js'
import { OLDER_DATA_STATUS } from '@/data/provider/types.js'
import type { SymbolSpec } from '@/data/symbolSpec.js'
import { createSignal } from '@/foundation/reactivity/index.js'
import type { KLineData } from '@/foundation/types/price.js'
import { describe, expect, it } from 'vitest'
import { DRAWING_SERIES_MAX_BARS } from '../types.js'
import { createDrawingSeriesReader } from '../impl/DrawingSeriesReader.js'

const DAY = 86_400_000

/** 日线图表；品种能力由用例显式注入。 */
const INSTRUMENT: InstrumentDescriptor = {
  id: 'test:600000',
  source: 'test',
  symbol: '600000',
  name: '测试品种',
  instrumentType: 'stock',
  exchange: 'SSE',
  capabilities: {},
}

const SPEC: SymbolSpec = { instrument: INSTRUMENT, period: 'D', adjust: 'none' }

/** GOTDX 一类的声明：没有 240，但有时段更细的分钟线。 */
const MINUTE_SOURCE = ['1', '5', '15', '30', '60', 'D']

/** 一根测试 K 线。 */
function bar(timestamp: number): KLineData {
  return { timestamp, open: 10, high: 11, low: 9, close: 10, volume: 100 }
}

/** 可控的共享序列替身：buffer、加载与错误都可手动推进。 */
interface FakeSeries {
  readonly series: BarsSeries
  readonly reads: Array<readonly [number, number]>
  readonly disposed: () => boolean
  /** 直接写入 buffer，等价于历史页已经合并。 */
  seed(bars: readonly KLineData[]): void
  /** 结算在途的 readRange。 */
  resolve(bars: readonly KLineData[]): void
  setLoading(loading: boolean): void
  setError(message: string | null): void
  setOlderData(status: OlderDataStatus): void
}

function createFakeSeries(): FakeSeries {
  const reads: Array<readonly [number, number]> = []
  const data = createSignal<DataChange<KLineData>>({
    data: [],
    origin: 0,
    kind: DATA_CHANGE_KINDS.replace,
    start: 0,
    end: 0,
  })
  const loading = createSignal(true)
  const lastError = createSignal<string | null>(null)
  let bars: KLineData[] = []
  let loadedTimeRange: LoadedTimeRange | null = null
  let olderData: OlderDataStatus = OLDER_DATA_STATUS.UNKNOWN
  let disposed = false
  let settle: ((next: readonly KLineData[]) => void) | null = null

  /** 合并一页数据；等价于缓存写入后 buffer 的状态。 */
  function publish(next: readonly KLineData[]): void {
    bars = [...next]
    loadedTimeRange =
      bars.length === 0
        ? null
        : { earliestTs: bars[0]!.timestamp, latestTs: bars[bars.length - 1]!.timestamp }
    data.set({
      data: bars,
      origin: 0,
      kind: DATA_CHANGE_KINDS.replace,
      start: 0,
      end: bars.length,
    })
    loading.set(false)
  }

  const series: BarsSeries = {
    initialHistory: Promise.resolve(),
    startLive() {},
    ensureCoverageFrom: async () => 'covered',
    readRange(fromTime, toTime) {
      reads.push([fromTime, toTime])
      return new Promise<readonly KLineData[]>((resolve) => {
        settle = (next) => {
          publish(next)
          resolve(next)
        }
      })
    },
    sliceRange(fromTime, toTime) {
      return bars.filter((item) => item.timestamp >= fromTime && item.timestamp <= toTime)
    },
    data,
    loading,
    lastError,
    get loadedTimeRange() {
      return loadedTimeRange
    },
    get olderData() {
      return olderData
    },
    timezone: 'Asia/Shanghai',
    instrument: INSTRUMENT,
    capabilities: null,
    getRawData: () => bars,
    loadOlder: async () => 'covered',
    dispose() {
      disposed = true
    },
  }

  return {
    series,
    reads,
    disposed: () => disposed,
    seed: publish,
    resolve(next) {
      settle?.(next)
      settle = null
    },
    setLoading: (next) => loading.set(next),
    setError: (message) => lastError.set(message),
    setOlderData: (status) => {
      olderData = status
    },
  }
}

/** 测试夹具：读取器 + 假序列 + acquire 记录。 */
function createReader(
  options: { spec?: SymbolSpec | null; supported?: readonly string[] } = {},
) {
  const fake = createFakeSeries()
  const acquired: string[] = []
  let spec = options.spec === undefined ? SPEC : options.spec
  const supported = options.supported ?? MINUTE_SOURCE
  let updates = 0
  const reader = createDrawingSeriesReader({
    currentSpec: () => spec,
    chartPeriod: () => spec?.period ?? 'D',
    supportedPeriods: () => supported,
    aggregation: () => 'original',
    acquire: (next, _options: BarsOptions) => {
      acquired.push(next.period ?? '')
      return fake.series
    },
    onUpdate: () => {
      updates += 1
    },
  })
  return {
    reader,
    fake,
    acquired,
    updates: () => updates,
    setSpec(next: SymbolSpec | null) {
      spec = next
    },
  }
}

describe('createDrawingSeriesReader', () => {
  it('auto 只从数据源声明的更细周期里挑，不请求未声明档位', () => {
    const { reader, fake, acquired } = createReader()
    const query = { timeframe: 'auto', from: 0, to: DAY }
    expect(reader.read(query)).toEqual({ state: 'loading', timeframe: '60' })
    expect(acquired).toEqual(['60'])
    expect(fake.reads).toEqual([[0, DAY]])
  })

  it('声明里有 4h 时自动档位仍按图表周期的四分之一收敛', () => {
    const { reader } = createReader({ supported: [...MINUTE_SOURCE, '240'] })
    expect(reader.read({ timeframe: 'auto', from: 0, to: 3_600_000 })).toEqual({
      state: 'loading',
      timeframe: '240',
    })
  })

  it('显式档位受支持时直接使用', () => {
    const { reader, acquired } = createReader()
    expect(reader.read({ timeframe: '15', from: 0, to: DAY })).toEqual({
      state: 'loading',
      timeframe: '15',
    })
    expect(acquired).toEqual(['15'])
  })

  it('显式档位不在数据源声明里时按自动解析，不发起不支持周期的请求', () => {
    const { reader, acquired } = createReader()
    expect(reader.read({ timeframe: '240', from: 0, to: DAY })).toEqual({
      state: 'loading',
      timeframe: '60',
    })
    expect(acquired).toEqual(['60'])
  })

  it('buffer 已覆盖时同步返回切片，不发起读取', () => {
    const { reader, fake } = createReader()
    fake.seed([bar(0), bar(DAY), bar(2 * DAY)])
    expect(reader.read({ timeframe: '60', from: 0, to: DAY })).toEqual({
      state: 'ready',
      timeframe: '60',
      bars: [bar(0), bar(DAY)],
    })
    expect(fake.reads).toEqual([])
  })

  it('同一窗口只发起一次读取，结算后从 buffer 返回', () => {
    const { reader, fake, updates } = createReader()
    const query = { timeframe: '60', from: 0, to: DAY }
    reader.read(query)
    reader.read(query)
    expect(fake.reads).toHaveLength(1)

    fake.resolve([bar(0), bar(DAY)])
    expect(updates()).toBeGreaterThan(0)
    expect(reader.read(query)).toEqual({
      state: 'ready',
      timeframe: '60',
      bars: [bar(0), bar(DAY)],
    })
    expect(fake.reads).toHaveLength(1)
  })

  it('无数据且读取失败时给出明确状态', () => {
    const { reader, fake } = createReader()
    const query = { timeframe: '60', from: 0, to: DAY }
    reader.read(query)
    fake.setError('provider offline')
    fake.setLoading(false)
    expect(reader.read(query)).toEqual({ state: 'unavailable', reason: 'fetch-failed' })
  })

  it('历史耗尽且窗口仍未覆盖时不再重复请求', () => {
    const { reader, fake } = createReader()
    fake.seed([])
    fake.setOlderData(OLDER_DATA_STATUS.EXHAUSTED)
    const query = { timeframe: '60', from: -DAY, to: DAY }
    reader.read(query)
    reader.read(query)
    expect(fake.reads).toEqual([])
    expect(reader.read(query)).toEqual({ state: 'empty', timeframe: '60' })
  })

  it.each([
    {
      name: '数据源没有更细周期',
      supported: [] as readonly string[],
      query: { timeframe: 'auto', from: 0, to: DAY },
      reason: 'none-lower',
    },
    {
      name: '图表已是最细周期',
      supported: ['1'] as readonly string[],
      spec: { ...SPEC, period: '1' },
      query: { timeframe: 'auto', from: 0, to: 60_000 },
      reason: 'none-lower',
    },
    {
      name: '没有行情源',
      spec: null,
      query: { timeframe: 'auto', from: 0, to: DAY },
      reason: 'none-lower',
    },
    {
      name: '窗口过大',
      query: {
        timeframe: 'auto',
        from: 0,
        to: (DRAWING_SERIES_MAX_BARS + 1) * 3_600_000,
      },
      reason: 'too-wide',
    },
  ])('$name → $reason', ({ query, reason, ...options }) => {
    const { reader, fake } = createReader(options)
    expect(reader.read(query)).toEqual({ state: 'unavailable', reason })
    expect(fake.reads).toEqual([])
  })

  it('换品种时释放旧序列', () => {
    const { reader, fake, setSpec } = createReader()
    reader.read({ timeframe: '60', from: 0, to: DAY })
    setSpec({ ...SPEC, instrument: { ...INSTRUMENT, id: 'test:000001' } })
    reader.read({ timeframe: '60', from: 0, to: DAY })
    expect(fake.disposed()).toBe(true)
  })
})
