/**
 * 跨市场筛选器与 `d3-hierarchy` 正交矩形树图（Squarified Treemap）composable：
 * - 消费 Core 的 `MarketScreenerSource` 无头契约，支持指针驻留行序锁定与 75ms 悬停预取；
 * - 使用 `d3-hierarchy`（`treemapSquarify`）按板块与市值权重实时计算二维嵌套矩形与面积自适应 LOD。
 */
import type { MarketRuntime } from '@363045841yyt/klinechart-core'
import {
  buildMarketHeatmapTree,
  createScannerHttpScreenerSource,
  filterAndSortScreenerRows,
  type InstrumentDescriptor,
  isKLineAdjustment,
  isKLinePeriod,
  KLineAdjustment,
  KLinePeriod,
  type MarketScreenerSource,
  ORIGINAL_BAR_AGGREGATION,
  type ScreenerAssetPoolId,
  type ScreenerFactorPreset,
  type ScreenerRow,
  type ScreenerSortField,
} from '@363045841yyt/klinechart-core/market-data'
import {
  MARKET_BADGE_SVG_URLS,
  resolveKnownBrandLogoUrl,
} from '@vue-src/components/symbol/logo/impl/knownBrandLogos.js'
import type { SymbolLogoInput } from '@vue-src/components/symbol/logo/types.js'
import { hierarchy, treemap, treemapSquarify } from 'd3-hierarchy'
import { computed, nextTick, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'

/** 树图单元格按像素尺寸划分的 5 档细节层级。 */
export type TreemapCellLod = 'xl' | 'lg' | 'md' | 'sm' | 'dot'

/** 市场资产池标签元数据。 */
export const SCREENER_ASSET_POOLS: ReadonlyArray<{
  readonly id: ScreenerAssetPoolId
  readonly label: string
  readonly ariaLabel: string
  readonly badgeUrl: string
}> = [
  { id: 'cn', label: '沪深', ariaLabel: '沪深核心 (A 股)', badgeUrl: MARKET_BADGE_SVG_URLS.cn },
  {
    id: 'crypto',
    label: '加密',
    ariaLabel: '加密主流 (Crypto)',
    badgeUrl: MARKET_BADGE_SVG_URLS.crypto,
  },
  { id: 'us', label: '美股', ariaLabel: '美股科技 (US)', badgeUrl: MARKET_BADGE_SVG_URLS.us },
]

/** 多因子快捷条件芯片元数据。 */
export const SCREENER_FACTOR_PRESETS: ReadonlyArray<{
  readonly id: ScreenerFactorPreset
  readonly label: string
  readonly ariaLabel: string
}> = [
  { id: 'all', label: '全部', ariaLabel: '全部标的' },
  { id: 'breakout', label: '放量异动', ariaLabel: '放量异动' },
  { id: 'oversold', label: 'RSI 超卖', ariaLabel: 'RSI 超卖' },
  { id: 'bullish', label: '均线多头', ariaLabel: '均线多头' },
  { id: 'leaders', label: '强势领涨', ariaLabel: '强势领涨' },
]

interface D3TreemapNode {
  readonly kind: 'root' | 'sector' | 'leaf'
  readonly name: string
  readonly avgChangePct?: number
  readonly weight?: number
  readonly row?: ScreenerRow
  readonly children?: ReadonlyArray<D3TreemapNode>
}

const PREFETCH_BAR_LIMIT = 500

function classifyLod(w: number, h: number): TreemapCellLod {
  if (w >= 118 && h >= 92) return 'xl'
  if (w >= 72 && h >= 58) return 'lg'
  if (w >= 46 && h >= 34) return 'md'
  if (w >= 28 && h >= 18) return 'sm'
  return 'dot'
}

/** 转换微趋势数组为 SVG polyline 坐标串。 */
export function formatSparklinePoints(values: ReadonlyArray<number>): string {
  if (values.length === 0) return ''
  let min = Number.POSITIVE_INFINITY
  let max = Number.NEGATIVE_INFINITY
  for (const val of values) {
    if (val < min) min = val
    if (val > max) max = val
  }
  const span = max - min || 1
  return values
    .map((val, idx) => {
      const x = (idx / Math.max(1, values.length - 1)) * 78 + 1
      const y = 20 - ((val - min) / span) * 18
      return `${x.toFixed(1)},${y.toFixed(1)}`
    })
    .join(' ')
}

/** 格式化筛选器价格列。 */
export function formatScreenerPrice(value: number): string {
  if (!Number.isFinite(value)) return '—'
  if (value >= 1000) return value.toFixed(1)
  if (value >= 1) return value.toFixed(2)
  return value.toPrecision(4)
}

/** 数值正负语义类名。 */
export function screenerToneClass(value: number): string {
  if (value > 0) return 'is-up'
  if (value < 0) return 'is-down'
  return ''
}

/** 映射涨跌幅至七阶热力色阶类名。 */
export function screenerHeatmapBandClass(chg: number): string {
  if (chg >= 2.8) return 'is-up-3'
  if (chg >= 1.4) return 'is-up-2'
  if (chg >= 0.2) return 'is-up-1'
  if (chg <= -2.8) return 'is-down-3'
  if (chg <= -1.4) return 'is-down-2'
  if (chg <= -0.2) return 'is-down-1'
  return 'is-flat'
}

/** 构造 `SymbolAvatar` 输入描述。 */
export function toScreenerLogoInput(row: ScreenerRow): SymbolLogoInput {
  return {
    symbol: row.symbol,
    name: row.name,
    exchange: row.exchange,
    source: row.source,
    instrumentType: row.instrumentType,
    marketModelId: row.instrument.marketModelId,
    logoUrl: row.logoUrl ?? resolveKnownBrandLogoUrl(row.symbol),
  }
}

/**
 * 驱动筛选器抽屉与二维市值树图的状态与交互。
 */
export function useMarketScreener(
  props: {
    readonly runtime: MarketRuntime | null
    readonly source?: MarketScreenerSource
    readonly activeSymbol?: string
    readonly activePeriod?: string
    readonly activeAdjust?: string
  },
  onSelectInstrument: (instrument: InstrumentDescriptor) => void,
) {
  const defaultSource = createScannerHttpScreenerSource()
  const drawerHeight = ref(264)
  const activePool = ref<ScreenerAssetPoolId>('cn')
  const activeView = ref<'table' | 'heatmap'>('table')
  const activeFactor = ref<ScreenerFactorPreset>('all')
  const keyword = ref('')
  const sortKey = ref<ScreenerSortField>('changePct')
  const sortAsc = ref(false)
  const hydrating = ref(false)

  const poolRows = shallowRef<ReadonlyArray<ScreenerRow>>([])
  const pointerInBody = ref(false)
  const lockedOrderIds = shallowRef<ReadonlyArray<string> | null>(null)
  const heatmapHostRef = shallowRef<HTMLDivElement | null>(null)
  const stageSize = reactive({ width: 1280, height: 256 })

  let resizeObserver: ResizeObserver | null = null
  let hydrateAbort: AbortController | null = null
  let hoverTimer: ReturnType<typeof setTimeout> | null = null
  const prefetchedKeys = new Set<string>()

  function measureStage(): void {
    const el = heatmapHostRef.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    if (rect.width > 40 && rect.height > 40) {
      stageSize.width = Math.round(rect.width)
      stageSize.height = Math.round(rect.height)
    }
  }

  watch(heatmapHostRef, (el) => {
    resizeObserver?.disconnect()
    resizeObserver = null
    if (!el || typeof ResizeObserver === 'undefined') return
    measureStage()
    resizeObserver = new ResizeObserver(() => {
      measureStage()
    })
    resizeObserver.observe(el)
  })

  async function hydratePool(pool: ScreenerAssetPoolId, force = false): Promise<void> {
    hydrateAbort?.abort()
    const abortCtrl = new AbortController()
    hydrateAbort = abortCtrl
    hydrating.value = true
    try {
      const screener = props.source ?? defaultSource
      const page = await screener.query({
        pool,
        forceRefresh: force,
        signal: abortCtrl.signal,
      })
      if (abortCtrl.signal.aborted) return
      if (
        pointerInBody.value &&
        !force &&
        lockedOrderIds.value === null &&
        poolRows.value.length > 0
      ) {
        lockedOrderIds.value = filteredRows.value.map((row) => row.id)
      }
      poolRows.value = page.rows
    } finally {
      if (hydrateAbort === abortCtrl) {
        hydrateAbort = null
        hydrating.value = false
      }
    }
  }

  watch(
    activePool,
    (pool) => {
      lockedOrderIds.value = null
      void hydratePool(pool)
    },
    { immediate: true },
  )

  watch([activeFactor, keyword, sortKey, sortAsc], () => {
    lockedOrderIds.value = null
  })

  const filteredRows = computed<ReadonlyArray<ScreenerRow>>(() => {
    const sorted = filterAndSortScreenerRows(poolRows.value, {
      keyword: keyword.value,
      preset: activeFactor.value,
      sortBy: sortKey.value,
      sortAsc: sortAsc.value,
    })
    const locked = lockedOrderIds.value
    if (locked && locked.length > 0) {
      const orderMap = new Map(locked.map((id, idx) => [id, idx]))
      return sorted
        .slice()
        .sort((a, b) => (orderMap.get(a.id) ?? 999) - (orderMap.get(b.id) ?? 999))
    }
    return sorted
  })

  const treemapLayout = computed(() => {
    const treeModel = buildMarketHeatmapTree(poolRows.value, keyword.value)
    if (treeModel.children.length === 0) {
      return { sectors: [], leaves: [] }
    }

    const d3Input: D3TreemapNode = {
      kind: 'root',
      name: treeModel.name,
      children: treeModel.children.map((sector) => ({
        kind: 'sector',
        name: sector.name,
        avgChangePct: sector.avgChangePct,
        children: sector.children.map((leaf) => ({
          kind: 'leaf',
          name: leaf.name,
          weight: leaf.weight,
          row: leaf.row,
        })),
      })),
    }

    const root = hierarchy<D3TreemapNode>(d3Input)
      .sum((datum) => (datum.kind === 'leaf' ? Math.max(1, datum.weight ?? 1) : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0))

    const layout = treemap<D3TreemapNode>()
      .size([Math.max(320, stageSize.width), Math.max(160, stageSize.height)])
      .tile(treemapSquarify.ratio(1.16))
      .paddingOuter(3)
      .paddingTop((node) => (node.depth === 1 ? 19 : 0))
      .paddingInner((node) => (node.depth === 0 ? 4 : 2))
      .round(true)

    const computedRoot = layout(root)

    const sectors = (computedRoot.children ?? []).map((secNode) => ({
      sector: secNode.data.name,
      avgChangePct: secNode.data.avgChangePct ?? 0,
      x: secNode.x0,
      y: secNode.y0,
      w: Math.max(0, secNode.x1 - secNode.x0),
    }))

    const leaves = computedRoot.leaves().flatMap((leafNode) => {
      const row = leafNode.data.row
      if (!row) return []
      const w = Math.max(0, leafNode.x1 - leafNode.x0)
      const h = Math.max(0, leafNode.y1 - leafNode.y0)
      if (w < 8 || h < 8) return []
      return [
        {
          row,
          x: leafNode.x0,
          y: leafNode.y0,
          w,
          h,
          lod: classifyLod(w, h),
          displayTitle: row.shortName,
        },
      ]
    })

    return { sectors, leaves }
  })

  function switchView(next: 'table' | 'heatmap'): void {
    activeView.value = next
    if (next === 'heatmap' && drawerHeight.value < 296) {
      drawerHeight.value = 296
    }
    void nextTick(() => {
      measureStage()
    })
  }

  function toggleSort(key: ScreenerSortField): void {
    if (sortKey.value === key) {
      sortAsc.value = !sortAsc.value
      return
    }
    sortKey.value = key
    sortAsc.value = false
  }

  function onBodyPointerEnter(): void {
    pointerInBody.value = true
  }

  function onBodyPointerLeave(): void {
    pointerInBody.value = false
    lockedOrderIds.value = null
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
  }

  function schedulePrefetch(row: ScreenerRow): void {
    if (props.activeSymbol === row.symbol) return
    if (hoverTimer !== null) clearTimeout(hoverTimer)
    hoverTimer = setTimeout(() => {
      hoverTimer = null
      const dataSvc = props.runtime?.data
      if (!dataSvc) return
      const descriptor = row.instrument
      const supportedPeriods = descriptor.capabilities.bars?.periods ?? []
      const rawPeriod = props.activePeriod
      const effectivePeriod =
        rawPeriod && isKLinePeriod(rawPeriod) && supportedPeriods.includes(rawPeriod)
          ? rawPeriod
          : supportedPeriods.includes(KLinePeriod.Daily)
            ? KLinePeriod.Daily
            : supportedPeriods[0]
      if (!effectivePeriod) return
      const supportedAdjusts = descriptor.capabilities.bars?.adjustments ?? [KLineAdjustment.None]
      const rawAdjust = props.activeAdjust
      const effectiveAdjust =
        rawAdjust && isKLineAdjustment(rawAdjust) && supportedAdjusts.includes(rawAdjust)
          ? rawAdjust
          : (supportedAdjusts[0] ?? KLineAdjustment.None)
      const key = `${descriptor.id}:${effectivePeriod}:${effectiveAdjust}`
      if (prefetchedKeys.has(key)) return
      prefetchedKeys.add(key)
      void dataSvc
        .queryBars({
          source: descriptor.source,
          instrument: descriptor,
          symbol: descriptor.symbol,
          exchange: descriptor.exchange,
          instrumentType: descriptor.instrumentType,
          period: effectivePeriod,
          adjustment: effectiveAdjust,
          aggregation: ORIGINAL_BAR_AGGREGATION,
          limit: PREFETCH_BAR_LIMIT,
        })
        .catch(() => {
          prefetchedKeys.delete(key)
        })
    }, 75)
  }

  function selectRow(row: ScreenerRow): void {
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
    hydrateAbort?.abort()
    const logoUrl = resolveKnownBrandLogoUrl(row.symbol)
    onSelectInstrument(logoUrl ? { ...row.instrument, logoUrl } : row.instrument)
  }

  let startY = 0
  let startH = 264

  function onPointerMove(e: PointerEvent): void {
    const delta = startY - e.clientY
    drawerHeight.value = Math.max(196, Math.min(480, startH + delta))
  }

  function stopResize(): void {
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', stopResize)
  }

  function startResize(e: PointerEvent): void {
    startY = e.clientY
    startH = drawerHeight.value
    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', stopResize)
  }

  onBeforeUnmount(() => {
    stopResize()
    if (hoverTimer !== null) {
      clearTimeout(hoverTimer)
      hoverTimer = null
    }
    hydrateAbort?.abort()
    hydrateAbort = null
    resizeObserver?.disconnect()
    resizeObserver = null
  })

  return {
    drawerHeight,
    activePool,
    activeView,
    activeFactor,
    keyword,
    sortKey,
    sortAsc,
    hydrating,
    heatmapHostRef,
    filteredRows,
    treemapLayout,
    hydratePool,
    switchView,
    toggleSort,
    onBodyPointerEnter,
    onBodyPointerLeave,
    schedulePrefetch,
    selectRow,
    startResize,
  }
}
