/**
 * 内存基准筛选与板块热力图聚合实现：连接器未声明 screener 能力或处于受限离线环境时的零延迟基线。
 */
import type {
  MarketHeatmapSector,
  MarketHeatmapTree,
  MarketScreenerSource,
  ScreenerAssetPoolId,
  ScreenerLiveOverride,
  ScreenerPage,
  ScreenerQuery,
  ScreenerRow,
  ScreenerSeedInstrument,
} from '../types.js'
import {
  buildScreenerSparkline,
  computeScreenerRating,
  SCREENER_POOL_SEEDS,
  toScreenerInstrumentDescriptor,
} from './screenerSeeds.js'

/** 将种子与实时水合覆盖值合成完整的 `ScreenerRow` 列表。 */
export function materializeScreenerRows(
  seeds: ReadonlyArray<ScreenerSeedInstrument>,
  overrides?: Readonly<Record<string, ScreenerLiveOverride>>,
): ReadonlyArray<ScreenerRow> {
  return seeds.map((seed) => {
    const live = overrides?.[seed.id]
    const price = live?.price ?? seed.basePrice
    const changePct = live?.changePct ?? seed.baseChangePct
    const turnoverScore = live?.turnoverScore ?? seed.turnoverScore
    const turnoverLabel = live?.turnoverLabel ?? seed.turnoverLabel
    const rsi14 = live?.rsi14 ?? seed.baseRsi
    const ma20DevPct = live?.ma20DevPct ?? seed.baseMaDev
    const relVol = live?.relVol ?? (Math.abs(changePct) >= 2 ? 1.45 : 1.05)
    const sparkline =
      live?.sparkline ?? buildScreenerSparkline(seed.basePrice, seed.baseChangePct, seed.weight)
    const rating = computeScreenerRating(rsi14, ma20DevPct, changePct)
    return {
      ...seed,
      instrument: toScreenerInstrumentDescriptor(seed),
      price,
      changePct,
      turnoverScore,
      turnoverLabel,
      rsi14,
      ma20DevPct,
      relVol,
      sparkline,
      ratingLabel: rating.label,
      ratingTone: rating.tone,
    }
  })
}

/** 按多因子预设、搜索关键字与排序字段过滤并排序行集。 */
export function filterAndSortScreenerRows(
  rows: ReadonlyArray<ScreenerRow>,
  query: Omit<ScreenerQuery, 'pool'>,
): ReadonlyArray<ScreenerRow> {
  const q = query.keyword?.trim().toLowerCase() ?? ''
  const preset = query.preset ?? 'all'
  const filtered = rows.filter((row) => {
    if (q && !`${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(q)) return false
    if (preset === 'breakout') return row.relVol >= 1.25 && row.changePct > 0.5
    if (preset === 'oversold') return row.rsi14 <= 40
    if (preset === 'bullish') return row.ma20DevPct > 1.2 && row.rsi14 >= 52
    if (preset === 'leaders') return row.changePct >= 1.8
    return true
  })
  const sortField = query.sortBy ?? 'changePct'
  const dir = query.sortAsc ? 1 : -1
  const sorted = filtered.slice().sort((a, b) => (a[sortField] - b[sortField]) * dir)
  return query.limit !== undefined && query.limit > 0 ? sorted.slice(0, query.limit) : sorted
}

/** 按板块与市值权重构建层级热力图树（`MarketHeatmapTree`）。 */
export function buildMarketHeatmapTree(
  rows: ReadonlyArray<ScreenerRow>,
  keyword?: string,
): MarketHeatmapTree {
  const q = keyword?.trim().toLowerCase() ?? ''
  const visible = q
    ? rows.filter((row) => `${row.symbol} ${row.name} ${row.sector}`.toLowerCase().includes(q))
    : rows
  const sectorMap = new Map<string, ScreenerRow[]>()
  for (const row of visible) {
    const bucket = sectorMap.get(row.sector)
    if (bucket) bucket.push(row)
    else sectorMap.set(row.sector, [row])
  }
  const sectors: MarketHeatmapSector[] = [...sectorMap.entries()].map(([sector, items]) => {
    const totalWeight = items.reduce((sum, item) => sum + Math.max(1, item.weight), 0)
    const avgChangePct =
      totalWeight > 0
        ? items.reduce((sum, item) => sum + item.changePct * Math.max(1, item.weight), 0) /
          totalWeight
        : 0
    return {
      kind: 'sector',
      name: sector,
      totalWeight,
      avgChangePct,
      children: items.map((row) => ({
        kind: 'leaf',
        name: row.shortName,
        weight: Math.max(1, row.weight),
        changePct: row.changePct,
        row,
      })),
    }
  })
  return {
    kind: 'root',
    name: 'market',
    children: sectors,
  }
}

/**
 * 创建纯内存无头筛选器数据源。
 */
export function createInMemoryScreenerSource(
  seedsByPool: Readonly<
    Record<ScreenerAssetPoolId, ReadonlyArray<ScreenerSeedInstrument>>
  > = SCREENER_POOL_SEEDS,
): MarketScreenerSource {
  return {
    capability: {
      pools: ['cn', 'crypto', 'us'],
      supportsHeatmap: true,
    },
    async query(request: ScreenerQuery): Promise<ScreenerPage> {
      const seeds = seedsByPool[request.pool] ?? []
      const materialized = materializeScreenerRows(seeds)
      const rows = filterAndSortScreenerRows(materialized, request)
      return {
        pool: request.pool,
        rows,
        total: rows.length,
        liveHydrated: false,
      }
    },
    async heatmap(request): Promise<MarketHeatmapTree> {
      const seeds = seedsByPool[request.pool] ?? []
      const materialized = materializeScreenerRows(seeds)
      return buildMarketHeatmapTree(materialized, request.keyword)
    },
  }
}
