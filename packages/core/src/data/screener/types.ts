/**
 * 跨市场标的筛选器（Screener）与板块市值热力图（Market Heatmap）无头契约。
 */
import type { InstrumentDescriptor, InstrumentType } from '@/data/provider/types.js'

/** 内置跨市场资产池标识。 */
export type ScreenerAssetPoolId = 'cn' | 'crypto' | 'us'

/** 多因子快捷过滤预设。 */
export type ScreenerFactorPreset = 'all' | 'breakout' | 'oversold' | 'bullish' | 'leaders'

/** 可排序数值字段。 */
export type ScreenerSortField =
  | 'price'
  | 'changePct'
  | 'turnoverScore'
  | 'rsi14'
  | 'ma20DevPct'
  | 'weight'

/** 技术信号倾向。 */
export type ScreenerRatingTone = 'bull' | 'neutral' | 'bear'

/** 静态基准品种定义，用于构建标准 InstrumentDescriptor 与离线兜底快照。 */
export interface ScreenerSeedInstrument {
  readonly id: string
  readonly symbol: string
  readonly name: string
  readonly shortName: string
  readonly source: string
  readonly exchange: string
  readonly instrumentType: InstrumentType
  readonly sector: string
  readonly weight: number
  readonly basePrice: number
  readonly baseChangePct: number
  readonly turnoverScore: number
  readonly turnoverLabel: string
  readonly baseRsi: number
  readonly baseMaDev: number
  readonly logoUrl?: string
}

/** 批量实时扫描水合增量字段。 */
export interface ScreenerLiveOverride {
  readonly price: number
  readonly changePct: number
  readonly turnoverScore?: number
  readonly turnoverLabel?: string
  readonly rsi14: number
  readonly ma20DevPct: number
  readonly relVol: number
  readonly sparkline: ReadonlyArray<number>
}

/** 标准化筛选结果行。 */
export interface ScreenerRow extends ScreenerSeedInstrument {
  readonly instrument: InstrumentDescriptor
  readonly price: number
  readonly changePct: number
  readonly rsi14: number
  readonly ma20DevPct: number
  readonly relVol: number
  readonly sparkline: ReadonlyArray<number>
  readonly ratingLabel: string
  readonly ratingTone: ScreenerRatingTone
}

/** 筛选器分页与过滤查询输入。 */
export interface ScreenerQuery {
  readonly pool: ScreenerAssetPoolId
  readonly keyword?: string
  readonly preset?: ScreenerFactorPreset
  readonly sortBy?: ScreenerSortField
  readonly sortAsc?: boolean
  readonly limit?: number
  readonly forceRefresh?: boolean
  readonly signal?: AbortSignal
}

/** 筛选器查询响应。 */
export interface ScreenerPage {
  readonly pool: ScreenerAssetPoolId
  readonly rows: ReadonlyArray<ScreenerRow>
  readonly total: number
  readonly liveHydrated: boolean
}

/** 热力图叶子节点（单个成分标的）。 */
export interface MarketHeatmapLeaf {
  readonly kind: 'leaf'
  readonly name: string
  readonly weight: number
  readonly changePct: number
  readonly row: ScreenerRow
}

/** 热力图板块分组节点。 */
export interface MarketHeatmapSector {
  readonly kind: 'sector'
  readonly name: string
  readonly totalWeight: number
  readonly avgChangePct: number
  readonly children: ReadonlyArray<MarketHeatmapLeaf>
}

/** 板块市值热力图根树结构。 */
export interface MarketHeatmapTree {
  readonly kind: 'root'
  readonly name: string
  readonly children: ReadonlyArray<MarketHeatmapSector>
}

/** 数据源可选声明的筛选器能力元数据。 */
export interface ScreenerCapability {
  readonly pools: ReadonlyArray<ScreenerAssetPoolId>
  readonly supportsHeatmap: boolean
}

/** 无头筛选与热力图数据源接口。 */
export interface MarketScreenerSource {
  readonly capability: ScreenerCapability
  query(request: ScreenerQuery): Promise<ScreenerPage>
  heatmap(request: {
    readonly pool: ScreenerAssetPoolId
    readonly keyword?: string
    readonly forceRefresh?: boolean
    readonly signal?: AbortSignal
  }): Promise<MarketHeatmapTree>
}
