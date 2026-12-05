/** 商品品牌图标契约：统一品种输入切片、市场目录查询键与解析结果。 */

export type SymbolAvatarSize = 'xs' | 'sm' | 'md'

export type ScannerMarket = 'china' | 'hongkong' | 'america'

export interface ScannerTickerTarget {
  readonly market: ScannerMarket
  readonly ticker: string
}

/** 视图层消费的最小品种字段；工具栏、搜索列表、自选面板与标签栏直接传入 InstrumentDescriptor。 */
export interface SymbolLogoInput {
  readonly symbol: string
  readonly name?: string
  readonly exchange?: string
  readonly instrumentType?: string
  readonly source?: string
  readonly marketModelId?: string
  readonly logoUrl?: string
}

export interface SymbolLogoDescriptor {
  readonly kind: 'mock' | 'brand'
  /** 按优先级排列的确定性矢量图标候选地址（SVG 优先）。 */
  readonly candidates: readonly string[]
  /** 需要通过远程市场目录批量解析矢量 logoid 的目标键（如 SSE:600519）。 */
  readonly scannerTarget: ScannerTickerTarget | null
  /** 图标不可用或加载前的语义化单字标识（如 600519 贵州茅台 -> 贵）。 */
  readonly monogram: string
  /** 稳定映射到主题指标色板 --klc-color-palette-i1..i10 的槽位（1..10）。 */
  readonly paletteIndex: number
}

export interface SymbolLogoDirectory {
  /** 读取已缓存的矢量图标地址；未决返回 undefined，明确无图标返回 null。 */
  peek(target: ScannerTickerTarget): string | null | undefined
  /** 请求解析目标市场品种的矢量图标地址；同微任务内按市场自动合并批量查询。 */
  lookup(target: ScannerTickerTarget): Promise<string | null>
}
