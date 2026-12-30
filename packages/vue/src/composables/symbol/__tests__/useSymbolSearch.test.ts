/** 统一品种搜索：远端目录是唯一结果来源，验证请求条件、竞态与错误状态。 */
import type { InstrumentType } from '@363045841yyt/klinechart-core/market-data'
import { makeSearchableSymbol, TEST_SYMBOLS } from '@vue-src/composables/__tests__/testSymbols.js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import {
  type SearchableSymbol,
  type SymbolSearchFn,
  symbolIdentityKey,
  uniqueSymbolsByIdentity,
  useSymbolSearch,
} from '../useSymbolSearch'

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise
  })
  return { promise, resolve }
}

describe('useSymbolSearch', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('debounces remote search and returns only the remote result set', async () => {
    const search = vi
      .fn<SymbolSearchFn<SearchableSymbol>>()
      .mockResolvedValue([
        TEST_SYMBOLS[0]!,
        makeSearchableSymbol({ id: 'gotdx:stock:1:600036', symbol: '600036', name: '招商银行' }),
      ])
    const query = ref('')
    const state = useSymbolSearch({ query, search: ref(search) })

    query.value = '600'
    await nextTick()
    expect(state.results.value).toEqual([])
    expect(search).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(250)
    expect(search).toHaveBeenCalledWith(
      expect.objectContaining({ keyword: '600', limit: 20, signal: expect.any(AbortSignal) }),
    )
    expect(state.results.value.map((item) => item.symbol)).toEqual(['600519', '600036'])
    expect(state.loading.value).toBe(false)
  })

  it('forwards source and instrument type filters and re-searches when they change', async () => {
    const search = vi.fn<SymbolSearchFn<SearchableSymbol>>().mockResolvedValue([])
    const query = ref('A')
    const sourceFilter = ref<'all' | string>('tradingview')
    const instrumentTypes = ref<readonly InstrumentType[]>(['fund', 'etf'])
    useSymbolSearch({
      query,
      search: ref(search),
      sourceFilter,
      instrumentTypes,
      defaultSources: ref(['gotdx', 'tradingview']),
    })

    await vi.advanceTimersByTimeAsync(250)
    expect(search).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: 'A',
        sources: ['tradingview'],
        instrumentTypes: ['fund', 'etf'],
      }),
    )

    sourceFilter.value = 'all'
    instrumentTypes.value = ['stock']
    await nextTick()
    await vi.advanceTimersByTimeAsync(250)
    expect(search).toHaveBeenLastCalledWith(
      expect.objectContaining({
        keyword: 'A',
        sources: ['gotdx', 'tradingview'],
        instrumentTypes: ['stock'],
      }),
    )
  })

  it('searches with an empty keyword so backend catalog is the single source', async () => {
    const search = vi.fn<SymbolSearchFn<SearchableSymbol>>().mockResolvedValue(TEST_SYMBOLS)
    const state = useSymbolSearch({ query: ref(''), search: ref(search) })

    await vi.advanceTimersByTimeAsync(250)

    expect(search).toHaveBeenCalledWith(expect.objectContaining({ keyword: '' }))
    expect(state.results.value).toEqual(TEST_SYMBOLS)
  })

  it('ignores an older response that resolves after a newer query', async () => {
    const first = deferred<ReadonlyArray<SearchableSymbol>>()
    const second = deferred<ReadonlyArray<SearchableSymbol>>()
    const signals: AbortSignal[] = []
    const search: SymbolSearchFn<SearchableSymbol> = (request) => {
      signals.push(request.signal)
      return signals.length === 1 ? first.promise : second.promise
    }
    const query = ref('first')
    const state = useSymbolSearch({ query, search: ref(search) })

    await vi.advanceTimersByTimeAsync(250)
    query.value = 'second'
    await nextTick()
    expect(signals[0]?.aborted).toBe(true)
    await vi.advanceTimersByTimeAsync(250)
    second.resolve([
      makeSearchableSymbol({
        id: 'test:SECOND',
        source: 'test',
        symbol: 'SECOND',
        name: 'Second',
        instrumentType: 'unknown',
        exchange: 'TEST',
      }),
    ])
    await Promise.resolve()
    first.resolve([
      makeSearchableSymbol({
        id: 'test:FIRST',
        source: 'test',
        symbol: 'FIRST',
        name: 'First',
        instrumentType: 'unknown',
        exchange: 'TEST',
      }),
    ])
    await Promise.resolve()

    expect(state.results.value.map((item) => item.symbol)).toEqual(['SECOND'])
  })

  it.each([
    {
      name: '同一代码在不同市场生成不同身份',
      a: { ...TEST_SYMBOLS[0]!, id: 'gotdx:stock:1:600519' },
      b: { ...TEST_SYMBOLS[0]!, id: 'gotdx:ex:31:600519' },
      equal: false,
    },
    {
      name: '同一 ID 在不同 source 下不同身份',
      a: { ...TEST_SYMBOLS[0]!, id: 'stock:600519', source: 'first' },
      b: { ...TEST_SYMBOLS[0]!, id: 'stock:600519', source: 'second' },
      equal: false,
    },
    {
      name: 'providerRef 变化不影响身份',
      a: { ...TEST_SYMBOLS[0]!, providerRef: { market: 1 } },
      b: { ...TEST_SYMBOLS[0]!, providerRef: { category: 31 } },
      equal: true,
    },
  ])('$name', ({ a, b, equal }) => {
    expect(symbolIdentityKey(a) === symbolIdentityKey(b)).toBe(equal)
  })

  it('keeps comparison candidates with the same code but distinct identities', () => {
    const first = { ...TEST_SYMBOLS[0]!, id: 'gotdx:stock:1:600519' }
    const duplicate = { ...TEST_SYMBOLS[0]!, id: 'gotdx:ex:1:600519', exchange: 'CN' }

    expect(uniqueSymbolsByIdentity([first, duplicate])).toEqual([first, duplicate])
  })

  it('clears results and exposes an error when remote search fails', async () => {
    const search = vi.fn<SymbolSearchFn<SearchableSymbol>>().mockRejectedValue(new Error('offline'))
    const state = useSymbolSearch({ query: ref('Apple'), search: ref(search) })

    await vi.advanceTimersByTimeAsync(250)

    expect(state.results.value).toEqual([])
    expect(state.error.value).toBe(true)
    expect(state.loading.value).toBe(false)
  })
})
