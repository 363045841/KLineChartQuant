/** Request 的脚本接口与可跨 Worker 传递的行情快照。 */

import type {
  DataSource,
  KLineTimeframe,
  OptionDataStatus,
  OptionIvHistoryRow,
  OptionMetricsRow,
  ScriptTimeContext,
  Timeframe,
} from '@363045841yyt/klinechart-plot-contracts'
import type { Bar } from '../contracts/input.js'
import type { Series } from '../series/types.js'

export type RequestValue = number | string | boolean | null | readonly RequestValue[]
export type RequestResult<T> = T extends Series
  ? number
  : T extends readonly unknown[]
    ? { readonly [K in keyof T]: RequestResult<T[K]> }
    : T

export interface SecurityOptions {
  /** 目标来源的 source；仅当请求品种与图表品种不同时必须显式指定。 */
  readonly source?: DataSource
  /** 图表历史起点之前额外加载的目标周期预热根数，缺省 300。 */
  readonly calcBarsCount?: number
  /** 缺口策略：`off` 延续最近可用结果，`on` 只在新目标结果出现时输出，其余点留空。 */
  readonly gaps?: 'off' | 'on'
  /** 周期选「自动」时要覆盖的窗口（分钟）；仅 lower_tf 的 auto 生效。 */
  readonly calcLookbackMinutes?: number
  /** 周期选「自动」时的明细根数预算；仅 lower_tf 的 auto 生效。 */
  readonly maxBars?: number
}

export interface LowerTimeframeOptions extends Omit<SecurityOptions, 'gaps'> {
  /** 高于主图的请求周期：默认报错，开启时返回空数组。 */
  readonly ignoreInvalidTimeframe?: boolean
}

export type IntrabarResult<T> = T extends readonly unknown[]
  ? { readonly [K in keyof T]: readonly RequestResult<T[K]>[] }
  : readonly RequestResult<T>[]

/** 跨品种、跨周期取数入口，等价于 Pine 的 request.security。 */
export interface ScriptRequest {
  /** 按时间升序返回当前主图bar内全部可用明细；元组表达式返回对应的多个数组。 */
  securityLowerTf<T extends RequestValue | Series | readonly (RequestValue | Series)[]>(
    symbol: string,
    timeframe: Timeframe,
    expression: () => T,
    options?: LowerTimeframeOptions,
  ): IntrabarResult<T>
  /**
   * 在指定品种、周期的上下文中计算 expression，再将计算结果对齐到当前图表品种的 K 线时间槽位上。
   *
   * | 参数 | 类型 | 含义 |
   * | --- | --- | --- |
   * | `symbol` | `string` | 目标品种 |
   * | `timeframe` | `Timeframe` | 目标周期 |
   * | `expression` | `() => T` | 在目标品种、周期的上下文中执行的计算回调，可访问目标的 OHLC 数据；结果由 security 对齐到当前图表的时间槽位 |
   * | `options` | `SecurityOptions` | 来源、预热根数、缺口策略 |
   *
   * | 返回值 |
   * | --- |
   * | `expression` 的计算结果，对齐到当前图表品种的 K 线时间槽位；缺口按 `options.gaps` 策略处理 |
   *
   * **用法：**
   *
   * ```ts
   * const [o, h, l, c] = request.security(syminfo.tickerId, Timeframe.hour1, () => [open, high, low, close] as const)
   * ```
   */
  security<T extends RequestValue | Series | readonly (RequestValue | Series)[]>(
    symbol: string,
    timeframe: KLineTimeframe,
    expression: () => T,
    options?: SecurityOptions,
  ): RequestResult<T>
}

export interface SecurityRequest extends SecurityOptions {
  /** 编译器记录元组列数，空行情仍返回对应空列，不依赖首根行情推断形状。 */
  readonly tupleSize?: number
  readonly mode?: 'security' | 'lower_tf'
  readonly ignoreInvalidTimeframe?: boolean
  readonly id: string
  readonly symbol: string
  /**
   * 目标周期写法。
   *
   * 这里是跨 Worker 的计划值而非作者输入面：宿主仍接受 Provider 周期名与短写法的历史写法，
   * 校验统一由 core 的 requestPeriod 负责，因此不做 Timeframe 收窄。
   */
  readonly timeframe: string
}

export interface RequestSnapshot {
  readonly id: string
  readonly bars: readonly Bar[]
  /** 目标序列本次的变化；由宿主显式给出，消费端不再比较行情。 */
  readonly change: import('@363045841yyt/klinechart-plot-contracts').ComputeChange
}

/** 宿主为一次脚本计算预取的期权快照；脚本内同步读取，不自行取数。 */
export interface ScriptOptionContext {
  readonly underlying: string
  readonly status: OptionDataStatus
  /** 按采集时刻升序的分析快照。 */
  readonly metrics: readonly OptionMetricsRow[]
  /** 按日期升序的历史回填 IV。 */
  readonly ivHistory: readonly OptionIvHistoryRow[]
}

export interface ScriptRequestContext {
  readonly symbol: string
  readonly time?: ScriptTimeContext
  /**
   * 图表品种的最小报价单位。
   *
   * 宿主从品种描述里取出后随上下文传入，脚本据此按品种精度格式化价格；
   * 品种没有提供精度或宿主较旧时缺省，脚本侧按 0 处理。
   */
  readonly tickSize?: number
  /** 期权快照；没有期权能力时为 null。 */
  readonly option?: ScriptOptionContext | null
  readonly snapshots: readonly RequestSnapshot[]
}

export interface RequestExecution {
  readonly symbol: string
  readonly time?: ScriptTimeContext
  /** 本次运行品种的最小报价单位；宿主没提供时缺省，脚本按 0 处理。 */
  readonly tickSize?: number
  /** 宿主预取的期权快照；没有期权能力时为 null。 */
  readonly option?: ScriptOptionContext | null
  readonly expressionId?: string
  readonly results: Readonly<Record<string, readonly RequestValue[]>>
}
