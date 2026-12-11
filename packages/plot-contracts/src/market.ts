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
 * @summary 周期与明细档位
 *
 * 脚本周期取值的唯一表：真实 K 线周期 + 低周期请求专用的虚拟档位 `auto`。
 *
 * `auto` 不是 K 线周期：它不进入 `KLinePeriod` / `KLINE_PERIODS`，由宿主按主图周期
 * 与根数预算解析成具体周期后再取数，只允许用于 `request.securityLowerTf`。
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

/** 真实 K 线周期；排除只用于低周期请求的虚拟档位 `auto`。 */
export type KLineTimeframe = Exclude<Timeframe, 'auto'>

/** 真实周期清单；参数面板默认选项与 `request.security` 校验共用同一份。 */
export const KLINE_TIMEFRAMES: readonly KLineTimeframe[] = Object.values(Timeframe).filter(
  (value): value is KLineTimeframe => value !== Timeframe.auto,
)

/** 周期校验集合；只在模块内建一次，避免调用方各自复制清单。 */
const KLINE_TIMEFRAME_SET: ReadonlySet<string> = new Set(KLINE_TIMEFRAMES)

/**
 * 判断任意字符串是否为真实 K 线周期。
 *
 * `auto` 返回 false：它不是可请求的 K 线周期，只能由宿主解析成真实周期。
 *
 * @param value 待判断的周期写法
 * @returns 是否为真实 K 线周期
 */
export function isKLineTimeframe(value: string): value is KLineTimeframe {
  return KLINE_TIMEFRAME_SET.has(value)
}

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
  readonly timeframe: KLineTimeframe
  readonly calcBarsCount: number
}

/** 自动明细：宿主按主图周期与根数预算解析周期，脚本只声明要覆盖的窗口。 */
export interface AutoIndicatorBarsRequest extends IndicatorBarsRequestBase {
  readonly timeframe: 'auto'
  /** 要覆盖的窗口（分钟）。auto 必填，宿主据此换算明细根数。 */
  readonly calcLookbackMinutes: number
  /** 明细根数预算；缺省按 `DEFAULT_AUTO_DETAIL_BARS`。 */
  readonly maxBars?: number
}

export type IndicatorBarsRequest = PeriodIndicatorBarsRequest | AutoIndicatorBarsRequest

/** 自动明细周期的默认根数预算。 */
export const DEFAULT_AUTO_DETAIL_BARS = 20000

/**
 * 一次脚本运行最多带多少条期权快照。
 *
 * 采集是分钟级，1440 条约一整天；更长的历史在图上已超出任何一段可视范围，
 * 只会放大跨线程载荷。
 */
export const DEFAULT_OPTION_HISTORY_ROWS = 1440

/** 期权关键位请求：按期权标的取最近若干条快照。 */
export interface OptionLevelsRequest {
  /** 期权标的，形如 `BTC`、`SOL`；取值集合由数据端维护。 */
  readonly underlying: string
  /**
   * 最多取多少条快照，缺省 1 表示只要最新一条。
   *
   * 脚本一次运行按 `DEFAULT_OPTION_HISTORY_ROWS` 请求，够画一整天。
   */
  readonly historyLimit?: number
}

/**
 * 一条期权关键位快照。
 *
 * 主图默认口径是近月（最近一个到期日）；`allChain*` 是 90 天内全链聚合，作参考线。
 * `gammaFlipSource` 说明主图翻转位来自近月还是全链兜底。
 *
 * 取数约定：按 `capturedAt` 升序，行与行不重复；金额字段一律 USD，
 * 波动率字段一律百分数（`68.76` 表示 68.76%），与图表报价同量纲，消费方不再换算。
 */
export interface OptionLevelsRow {
  /** 采集时刻（毫秒，UTC，服务端时钟）；升序排列依据 */
  readonly capturedAt: number
  /** 近月到期日 */
  readonly nearTermExpiryIso: string
  /** 近月剩余天数 */
  readonly nearTermDteDays: number
  /** 近月平值隐含波动率，百分数（44.4 表示 44.4%）；缺失为 null */
  readonly atmIvPercent: number | null
  /** 最近一次采集的现货指数 */
  readonly spotIndex: number
  /** 主图翻转位；缺失为 null */
  readonly gammaFlipUsd: number | null
  /** 主图翻转位来源 */
  readonly gammaFlipSource: 'near-term' | 'all-chain'
  /** 近月 Call 墙行权价（OI 口径：该方向持仓最集中）；缺失为 null */
  readonly callWallUsd: number | null
  /** 近月 Put 墙行权价（OI 口径）；缺失为 null */
  readonly putWallUsd: number | null
  /** 近月 Gamma 加权 Call 墙行权价（OI×Γ 最大，主口径：日内对冲火力最密集处）；缺失为 null */
  readonly callGammaWallUsd: number | null
  /** 近月 Gamma 加权 Put 墙行权价（OI×Γ 最大）；缺失为 null */
  readonly putGammaWallUsd: number | null
  /** 近月最大痛点；缺失为 null */
  readonly maxPainUsd: number | null
  /** 近月 ±1σ 下沿；缺失为 null */
  readonly sigmaLowerUsd: number | null
  /** 近月 ±1σ 上沿；缺失为 null */
  readonly sigmaUpperUsd: number | null
  /** 近月 ±2σ 下沿；缺失为 null */
  readonly sigma2LowerUsd: number | null
  /** 近月 ±2σ 上沿；缺失为 null */
  readonly sigma2UpperUsd: number | null
  /** 全链翻转位；缺失为 null */
  readonly allChainGammaFlipUsd: number | null
  /** 全链 Call 墙行权价；缺失为 null */
  readonly allChainCallWallUsd: number | null
  /** 全链 Put 墙行权价；缺失为 null */
  readonly allChainPutWallUsd: number | null
  /** 全链最大痛点；缺失为 null */
  readonly allChainMaxPainUsd: number | null
  /** 近月 P/C 持仓比；缺失为 null */
  readonly putCallOiRatio: number | null
  /** 全链 P/C 持仓比；缺失为 null */
  readonly allChainPutCallOiRatio: number | null
}

/** 历史聚合位的默认窗口天数：那批数据只覆盖一个季度左右。 */
export const DEFAULT_OPTION_HISTORICAL_DAYS = 120

/** 历史聚合位请求。 */
export interface OptionHistoricalRequest {
  /** 期权标的，形如 `BTC`。 */
  readonly underlying: string
  /** 最多取最近多少天，缺省 `DEFAULT_OPTION_HISTORICAL_DAYS`。 */
  readonly days?: number
}

/**
 * 一条历史聚合位。
 *
 * 只有 5 个价位，**没有持仓、IV 与全链字段**：它不是按全链本地反算的，
 * 而是对方算好的非等间隔快照（中位 16 分钟一条）。与主序列不是同一口径，
 * 画图时必须让读取方区分来源，不能拼成一条曲线。
 *
 * 取数约定：按 `capturedAt` 升序。这条序列只来自期权交易所的历史成交回填，
 * 目前只有 BTC / ETH 有数据，其它标的恒为空数组，消费方不得据此判定"数据端故障"。
 */
export interface OptionHistoricalRow {
  /** 采集时刻（毫秒，UTC） */
  readonly capturedAt: number
  /** Gamma 翻转位（近月口径）；缺失为 null */
  readonly gammaFlipUsd: number | null
  /** 全链 Gamma 翻转位；遗留数据没有该字段时为 null */
  readonly allChainGammaFlipUsd: number | null
  /** Call 墙行权价；缺失为 null */
  readonly callWallUsd: number | null
  /** Put 墙行权价；缺失为 null */
  readonly putWallUsd: number | null
  /** 最大痛点；缺失为 null */
  readonly maxPainUsd: number | null
  /** 现货价 */
  readonly spotUsd: number
}

/** 历史回填 IV 的默认窗口天数：一年足够覆盖任何副图窗口。 */
export const DEFAULT_OPTION_VOL_HISTORY_DAYS = 400

/** 历史回填 IV 请求。 */
export interface OptionVolHistoryRequest {
  /** 期权标的，形如 `BTC`。 */
  readonly underlying: string
  /** 最多取最近多少天，缺省 `DEFAULT_OPTION_VOL_HISTORY_DAYS`。 */
  readonly days?: number
}

/**
 * 一天的历史回填波动率。
 *
 * 它来自期权交易所的历史成交，只有波动率侧字段：**没有持仓**，因此不能用来算
 * 净 GEX、翻转位或墙位。平值 IV 取固定 30 天到期，与主图近月口径不是同一期限。
 *
 * 取数约定：按 `capturedAt` 升序，一天一行。目前只有 BTC / ETH 有回填数据。
 */
export interface OptionVolHistoryRow {
  /** UTC 日期 `YYYY-MM-DD` */
  readonly day: string
  /** 该日 00:00 UTC 毫秒 */
  readonly capturedAt: number
  /** 30 天常数到期的平值 IV 百分数；当天没有可用成交时为 null */
  readonly atmIvPercent: number | null
  /** 当天最短到期的平值 IV 百分数，仅作参照；缺失为 null */
  readonly nearTermIvPercent: number | null
  /** 25Δ 风险逆转，波动点；缺失为 null */
  readonly skew25dVolPoints: number | null
  /** 当天指数极差占中位数的比例；越大说明日内漂移越重 */
  readonly indexSpreadRatio: number
}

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
   * 当前图表品种映射到的期权标的，例如 `BTCUSDT` 映射到 `BTC`。
   *
   * 映射由宿主配置层维护；没有映射时为 null，脚本据此判定本图没有期权数据。
   */
  readonly optionUnderlying: string | null
  /** 本次计算的生命周期；只在宿主使用，不传入脚本或跨线程消息。 */
  readonly signal?: AbortSignal
  /** 根据主图已加载历史与预热根数准备快照，分页仍由游标驱动。 */
  loadBars(request: IndicatorBarsRequest, signal?: AbortSignal): Promise<readonly Bar[]>

  /**
   * 读期权关键位快照，按采集时刻升序返回。
   *
   * 数据由宿主注入的数据端提供。空数组表示本次没有可用数据，包含「没有数据端」、
   * 「没有采集」与「取数失败」三种情况；实现不得靠抛错表达失败，否则可选输入会打断指标计算。
   */
  loadOptionLevels(
    request: OptionLevelsRequest,
    signal?: AbortSignal,
  ): Promise<readonly OptionLevelsRow[]>

  /**
   * 读历史回填的波动率序列（日粒度）。
   *
   * 与 `loadOptionLevels` 是两条独立序列：它只覆盖波动率侧，时间跨度可达一年。
   * 空数组表示本次没有可用数据，包含「没有回填」与「取数失败」两种情况：
   * 期权是可选输入，取数失败不得抛错让指标计算中断。
   */
  loadOptionVolHistory(
    request: OptionVolHistoryRequest,
    signal?: AbortSignal,
  ): Promise<readonly OptionVolHistoryRow[]>

  /**
   * 读历史聚合位。
   *
   * 与 `loadOptionLevels` 是两条独立序列：它只有 5 个价位、采样更稀、口径不同。
   * 空数组表示本次没有可用数据，包含「没有历史」与「取数失败」两种情况；
   * 目前只有 BTC / ETH 有这条序列，其它标的恒为空。
   */
  loadOptionHistorical(
    request: OptionHistoricalRequest,
    signal?: AbortSignal,
  ): Promise<readonly OptionHistoricalRow[]>
}
