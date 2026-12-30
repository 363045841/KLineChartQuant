/** 品种搜索：查询条件统一交给远端目录，前端只保留一份结果与请求状态。 */
import type {
  InstrumentDescriptor,
  InstrumentSearchRequest,
  InstrumentType,
} from '@363045841yyt/klinechart-core/market-data'
import {
  getCurrentScope,
  type MaybeRefOrGetter,
  onScopeDispose,
  type Ref,
  ref,
  shallowRef,
  toValue,
  watch,
} from 'vue'

/** 搜索 UI 直接消费统一行情品种模型。 */
export type SearchableSymbol = InstrumentDescriptor

/** 统一品种身份键的输入类型；旧 controller 状态可提供回退字段。 */
export type SymbolIdentity =
  | Pick<InstrumentDescriptor, 'id'>
  | {
      id?: string
      symbol: string
      market: string
      exchange?: string
      source?: string
      params?: Readonly<Record<string, string | number | boolean>>
    }

/** 一次目录搜索请求；字段语义直接复用 Core 的 InstrumentSearchRequest。 */
export type SymbolSearchRequest = InstrumentSearchRequest & {
  readonly signal: AbortSignal
}

export type SymbolSearchFn<T extends SearchableSymbol = SearchableSymbol> = (
  request: SymbolSearchRequest,
) => Promise<ReadonlyArray<T>>

interface UseSymbolSearchOptions<T extends SearchableSymbol> {
  query: Ref<string>
  search: MaybeRefOrGetter<SymbolSearchFn<T> | undefined>
  /** 当前选中的聚合源；all 或未传表示不过滤 */
  sourceFilter?: MaybeRefOrGetter<string | 'all' | undefined>
  /** 当前选中的品种品类；省略或空数组表示全部品类 */
  instrumentTypes?: MaybeRefOrGetter<ReadonlyArray<InstrumentType> | undefined>
  /** 未选择具体源时的默认搜索范围；省略表示由 search 实现决定。 */
  defaultSources?: MaybeRefOrGetter<ReadonlyArray<string> | undefined>
  limit?: number
  debounceMs?: number
}

export function symbolIdentityKey(item: SymbolIdentity): string {
  if (item.id?.trim()) {
    const source =
      'source' in item && typeof item.source === 'string' ? item.source.trim() : ''
    return source ? `instrument:${source}:${item.id.trim()}` : `id:${item.id.trim()}`
  }
  if (!('symbol' in item) || !('market' in item)) return 'legacy:unknown'
  const params = Object.entries(item.params ?? {}).sort(([left], [right]) =>
    left.localeCompare(right),
  )
  return JSON.stringify([item.source ?? '', item.market, item.exchange ?? '', item.symbol, params])
}

export function uniqueSymbolsByIdentity<T extends SearchableSymbol>(
  symbols: ReadonlyArray<T>,
): T[] {
  const unique = new Map<string, T>()
  for (const item of symbols) {
    const key = symbolIdentityKey(item)
    if (!unique.has(key)) unique.set(key, item)
  }
  return [...unique.values()]
}

export function useSymbolSearch<T extends SearchableSymbol>(options: UseSymbolSearchOptions<T>) {
  const remoteResults = shallowRef<ReadonlyArray<T>>([])
  const loading = ref(false)
  const error = ref(false)
  const limit = options.limit ?? 20
  const debounceMs = options.debounceMs ?? 250
  let requestId = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let activeController: AbortController | undefined

  function activeSourceFilter(): string | undefined {
    const filter = options.sourceFilter === undefined ? 'all' : toValue(options.sourceFilter)
    if (!filter || filter === 'all') return undefined
    return filter
  }

  function activeInstrumentTypes(): ReadonlyArray<InstrumentType> | undefined {
    const types = options.instrumentTypes === undefined ? undefined : toValue(options.instrumentTypes)
    return types && types.length > 0 ? types : undefined
  }

  function scheduleSearch() {
    requestId++
    const currentRequest = requestId
    if (timer !== undefined) clearTimeout(timer)
    activeController?.abort()
    activeController = undefined
    loading.value = false
    error.value = false

    const search = toValue(options.search)
    if (!search) {
      remoteResults.value = []
      return
    }

    const source = activeSourceFilter()
    const sources = source ? [source] : toValue(options.defaultSources)
    const instrumentTypes = activeInstrumentTypes()

    timer = setTimeout(async () => {
      const controller = new AbortController()
      activeController = controller
      loading.value = true
      try {
        const found = await search({
          keyword: options.query.value.trim(),
          limit,
          signal: controller.signal,
          ...(sources === undefined ? {} : { sources }),
          ...(instrumentTypes === undefined ? {} : { instrumentTypes }),
        })
        if (currentRequest !== requestId) return
        remoteResults.value = found
      } catch {
        if (currentRequest !== requestId) return
        error.value = true
        remoteResults.value = []
      } finally {
        if (currentRequest === requestId) {
          activeController = undefined
          loading.value = false
        }
      }
    }, debounceMs)
  }

  watch(
    [
      options.query,
      () => toValue(options.search),
      () => toValue(options.sourceFilter),
      () => toValue(options.instrumentTypes),
      () => toValue(options.defaultSources),
    ],
    scheduleSearch,
    { immediate: true },
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      requestId++
      if (timer !== undefined) clearTimeout(timer)
      activeController?.abort()
    })
  }

  return { results: remoteResults, loading, error }
}
