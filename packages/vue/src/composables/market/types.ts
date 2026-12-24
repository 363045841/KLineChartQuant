/**
 * 行情数据源设置页的对外视图契约：连接视图、Provider 视图与页面导航状态。
 * 消费组件只读取这里已完整投影的判别联合，不自行补默认值或推导缺失状态。
 */

/** Provider 健康状态的展示色调。 */
export type MarketProviderStatusTone = 'online' | 'warning' | 'offline' | 'checking'

/** Provider 行的健康状态文案与色调。 */
export interface MarketProviderStatus {
  readonly label: string
  readonly tone: MarketProviderStatusTone
}

/** 单个 Provider 的完整展示模型；模板只消费该结构。 */
export interface MarketProviderView {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly enabled: boolean
  readonly status: MarketProviderStatus
  readonly badges: readonly string[]
}

/** 连接地址行：可编辑输入与宿主只读展示是互斥形态。 */
export type MarketConnectionAddressView =
  | {
      readonly kind: 'editable'
      readonly value: string
      readonly placeholder: string
      readonly error: string
    }
  | {
      readonly kind: 'readonly'
      readonly value: string
    }

/** 一个连接配置单元；Provider 列表始终非空，地址形态已在顶层归一化。 */
export interface MarketConnectionView {
  readonly id: string
  readonly title: string
  readonly networkConfigurable: boolean
  readonly address: MarketConnectionAddressView | null
  readonly providers: readonly [MarketProviderView, ...MarketProviderView[]]
}

/** 数据源页导航状态：只保存选中连接的 id，不保存连接对象副本。 */
export type MarketConnectionViewState =
  { kind: 'overview' } | { kind: 'detail'; connectionId: string }
