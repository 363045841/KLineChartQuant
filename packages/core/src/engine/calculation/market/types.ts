/**
 * 期权取数端口：core 只声明形状与「未注入即空」语义，HTTP 取数与缓存都在宿主实现里。
 */
import type {
  OptionHistoricalRequest,
  OptionHistoricalRow,
  OptionLevelsRequest,
  OptionLevelsRow,
  OptionVolHistoryRequest,
  OptionVolHistoryRow,
} from '@363045841yyt/klinechart-plot-contracts'

/**
 * 期权数据端：由宿主注入。
 *
 * 取数地址、缓存有效期与行映射口径都属于数据端实现，core 只按请求要结果。
 * 三条序列各自独立，缺数据一律返回空数组而不是抛错——期权数据是可选输入。
 */
export interface OptionFeed {
  /** 读期权关键位快照，按采集时刻升序返回。 */
  loadLevels(
    request: OptionLevelsRequest,
    signal?: AbortSignal,
  ): Promise<readonly OptionLevelsRow[]>
  /** 读历史回填的波动率序列（日粒度）。 */
  loadVolHistory(
    request: OptionVolHistoryRequest,
    signal?: AbortSignal,
  ): Promise<readonly OptionVolHistoryRow[]>
  /** 读历史聚合位。 */
  loadHistorical(
    request: OptionHistoricalRequest,
    signal?: AbortSignal,
  ): Promise<readonly OptionHistoricalRow[]>
}

/**
 * 未注入数据端时的唯一实现：三个方法恒返回空数组。
 *
 * 空数组表示「本图没有期权数据」，与查询失败同语义；不返回 0，也不抛错，
 * 脚本因此不需要区分「没有数据端」和「数据端没取到数据」。
 */
export const NO_OPTION_FEED: OptionFeed = Object.freeze({
  loadLevels: async () => [],
  loadVolHistory: async () => [],
  loadHistorical: async () => [],
})
