/**
 * 期权能力契约：数据形状来自 V2 扩展 schema，运行时只暴露绑定标的的只读 reader。
 *
 * 生成物在 `generated/options.ts`，禁止手改；本文件只做公开面选择与查询类型收窄，
 * 不重复定义任何字段。
 */
import type {
  OptionChainData,
  OptionChainRequest,
  OptionIvHistoryData,
  OptionIvHistoryRequest,
  OptionMetricsData,
  OptionMetricsRequest,
} from './generated/options.js'

export type {
  ExtensionId,
  ExtensionVersion,
  OptionCapabilities,
  OptionChainData,
  OptionChainRequest,
  OptionContract,
  OptionDataStatus,
  OptionIvHistoryData,
  OptionIvHistoryRequest,
  OptionIvHistoryRow,
  OptionMetricsData,
  OptionMetricsRequest,
  OptionMetricsRow,
  OptionProbeData,
  OptionResolution,
  OptionResolveData,
  OptionResolveRequest,
  OptionSurface,
  OptionType,
  OptionVenue,
} from './generated/options.js'

/** 关键位查询：标的由 reader 绑定，请求不再重复。 */
export type OptionChainQuery = Omit<OptionChainRequest, 'underlying'>

/** 分析快照查询：标的由 reader 绑定，请求不再重复。 */
export type OptionMetricsQuery = Omit<OptionMetricsRequest, 'underlying'>

/** 历史 IV 查询：标的由 reader 绑定，请求不再重复。 */
export type OptionIvHistoryQuery = Omit<OptionIvHistoryRequest, 'underlying'>

// Schema 生成的运行时守卫；消费端直接复用，不再手写字段校验。
export {
  isOptionChainData,
  isOptionIvHistoryData,
  isOptionMetricsData,
  isOptionProbeData,
  isOptionResolveData,
} from './generated/options.js'

/**
 * 绑定到单一标的的期权只读 reader。
 *
 * `underlying` 是这一份 reader 的身份；三个读面互相独立，缺数据时由响应里的
 * `status` 与 `truncated` 表达，不以抛出异常代替业务缺失。
 */
export interface OptionReader {
  readonly underlying: string

  /** 原始链：合约集合，字段见 `OptionContract`。 */
  chain(
    query?: OptionChainQuery,
    signal?: AbortSignal,
  ): Promise<OptionChainData>

  /** 分析快照：翻转位、墙、痛点、σ 带。 */
  metrics(
    query?: OptionMetricsQuery,
    signal?: AbortSignal,
  ): Promise<OptionMetricsData>

  /** 历史回填 IV：日粒度，独立序列。 */
  ivHistory(
    query?: OptionIvHistoryQuery,
    signal?: AbortSignal,
  ): Promise<OptionIvHistoryData>
}
