/** 指标读取宿主行情的中立契约；不暴露 Buffer、Provider 或可写状态。 */
import type { Bar } from './bar.js'
import type { ScriptTimeContext } from './time.js'

export type { ScriptMarketSession, ScriptSessionRange, ScriptTimeContext } from './time.js'

/**
 * @summary 数据源
 *
 * 内置数据源身份；指定后严格路由，不做跨来源回退。
 */
export const DataSource = {
  /** @summary 币安 */
  binance: 'binance',
  /** @summary 通达信 */
  gotdx: 'gotdx',
  /** @summary 证券宝 */
  baoStock: 'baostock',
  /** @summary TradingView */
  tradingView: 'tradingview',
  /** @summary MetaTrader 5 */
  mt5: 'mt5',
  /** @summary 同花顺 */
  ths: 'ths',
  /** @summary 模拟数据 */
  mock: 'mock',
} as const satisfies Record<string, string>
export type DataSource = (typeof DataSource)[keyof typeof DataSource]

/**
 * @summary 目标周期
 *
 * 脚本 `request.security` 的目标周期，由宿主注入为 VM 全局枚举。
 *
 * 取值是周期短写法，只登记图表已支持的周期；需要新周期时先扩 `KLinePeriod`，
 * 再在这里登记对应写法，宿主侧 `requestPeriod` 不接受未登记的值。
 */
export const Timeframe = {
  /**
   * @summary 自动
   *
   * 只用于低周期请求：宿主按主图周期选一个不粗于主图、且明细根数不超过预算的明细周期。
   * 用在 request.security 上会被拒绝。
   */
  auto: 'auto',
  /** @summary 1 分钟 */
  minute1: '1',
  /** @summary 5 分钟 */
  minute5: '5',
  /** @summary 15 分钟 */
  minute15: '15',
  /** @summary 30 分钟 */
  minute30: '30',
  /** @summary 1 小时 */
  hour1: '60',
  /** @summary 4 小时 */
  hour4: '240',
  /** @summary 日线 */
  day: 'D',
  /** @summary 周线 */
  week: 'W',
  /** @summary 月线 */
  month1: 'M',
  /** @summary 季线 */
  month3: '3M',
  /** @summary 年线 */
  month12: '12M',
} as const satisfies Record<string, string>
export type Timeframe = (typeof Timeframe)[keyof typeof Timeframe]

export const DEFAULT_REQUEST_BARS = 300
/** 低周期请求默认最多保留最近十万根实际明细，避免跨年分钟历史无限加载。 */
export const DEFAULT_INTRABAR_LIMIT = 100_000
/**
 * 低周期明细单页根数。
 *
 * 明细页只能按游标串行拉取（下一页依赖本页最早时间戳），根数太小会把一次
 * 覆盖数万根 1 分钟数据的请求拆成上百次往返。取 1000 是因为连接器的单页上限
 * 就是 1000（MT5 连接器对 limit > 1000 返回 422），再大只会整页失败。
 */
export const DEFAULT_INTRABAR_PAGE_LIMIT = 1000

export interface IndicatorBarsRequest {
  /** lower_tf 保留全部日内明细；security 为每个主图bar输出一个对齐值。 */
  readonly mode?: 'security' | 'lower_tf'
  readonly ignoreInvalidTimeframe?: boolean
  /** 目标来源的 source；同品种缺省继承图表来源，跨品种必须显式给出。 */
  readonly source?: string
  readonly symbol: string
  readonly timeframe: string
  readonly calcBarsCount: number
  /** 自动明细周期要覆盖的窗口（分钟）；仅在 timeframe 为 auto 时生效。 */
  readonly calcLookbackMinutes?: number
  /** 自动明细周期的根数预算；缺省按 DEFAULT_AUTO_DETAIL_BARS。 */
  readonly maxBars?: number
}

/** 自动明细周期的默认根数预算。 */
export const DEFAULT_AUTO_DETAIL_BARS = 20000

export interface IndicatorMarketContext {
  readonly symbol: string
  /**
   * 图表品种的最小报价单位，取自品种描述；品种没有提供时缺省。
   *
   * 脚本按它推断价格小数位，因此这里只透传宿主已解析的精度，不在读取路径上猜默认值。
   */
  readonly tickSize?: number
  readonly time?: ScriptTimeContext
  /** 本次计算的生命周期；只在宿主使用，不传入脚本或跨线程消息。 */
  readonly signal?: AbortSignal
  /** 根据主图已加载历史与预热根数准备快照，分页仍由游标驱动。 */
  loadBars(request: IndicatorBarsRequest, signal?: AbortSignal): Promise<readonly Bar[]>
}
