/** 指标读取宿主行情的中立契约；不暴露 Buffer、Provider 或可写状态。 */
import type { Bar } from './bar.js'
import { AUTO_PERIOD, type KLinePeriod } from './klinePeriod.js'
import type { OptionReader } from './option.js'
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
  /** @summary 美股（Finnhub 逐笔聚合 + Massive 历史回填） */
  usstock: 'usstock',
  /** @summary 模拟数据 */
  mock: 'mock',
} as const satisfies Record<string, string>
export type DataSource = (typeof DataSource)[keyof typeof DataSource]

export const DEFAULT_REQUEST_BARS = 300
/** 低周期请求默认最多保留最近十万根实际明细，避免跨年分钟历史无限加载。 */
export const DEFAULT_INTRABAR_LIMIT = 100_000

/** 请求的公共字段：模式、来源与目标品种。 */
interface IndicatorBarsRequestBase {
  /** lower_tf 保留全部日内明细；security 为每个主图bar输出一个对齐值。 */
  readonly mode?: 'security' | 'lower_tf'
  readonly ignoreInvalidTimeframe?: boolean
  /** 目标来源的 source；同品种缺省继承图表来源，跨品种必须显式给出。 */
  readonly source?: string
  readonly symbol: string
}

/** 显式周期：按根数预算取数。 */
export interface PeriodIndicatorBarsRequest extends IndicatorBarsRequestBase {
  readonly timeframe: KLinePeriod
  readonly calcBarsCount: number
}

/** 自动明细：宿主按主图周期与根数预算解析周期，脚本只声明要覆盖的窗口。 */
export interface AutoIndicatorBarsRequest extends IndicatorBarsRequestBase {
  readonly timeframe: typeof AUTO_PERIOD
  /** 要覆盖的窗口（分钟）。auto 必填，宿主据此换算明细根数。 */
  readonly calcLookbackMinutes: number
  /** 明细根数预算；缺省按 `DEFAULT_AUTO_DETAIL_BARS`。 */
  readonly maxBars?: number
}

export type IndicatorBarsRequest = PeriodIndicatorBarsRequest | AutoIndicatorBarsRequest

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
  /**
   * 当前图表品种可用的期权 reader；没有映射或没有期权数据源时为 null。
   *
   * reader 绑定当前标的，请求里不再重复 `underlying`；没有 reader 就是“本图没有期权能力”，
   * 拿到 reader 后的空数组才表示“本次没有数据”。
   */
  readonly option: OptionReader | null
  /** 本次计算的生命周期；只在宿主使用，不传入脚本或跨线程消息。 */
  readonly signal?: AbortSignal
  /** 根据主图已加载历史与预热根数准备快照，分页仍由游标驱动。 */
  loadBars(request: IndicatorBarsRequest, signal?: AbortSignal): Promise<readonly Bar[]>
}
