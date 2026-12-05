/**
 * 警报运行时：组合警报服务、行情订阅与存储，独立于图表生命周期。
 *
 * 时钟取自共享运行时，错误出口与存储都由宿主给出；本文件不提供默认值。
 */
import type { MarketRuntime } from '@/engine/runtime/index.js'
import type { AlertService, AlertStore } from '../types.js'
import { createAlertService } from './createAlertService.js'

export interface AlertRuntimeOptions {
  readonly runtime: MarketRuntime
  readonly store: AlertStore
  /** 持久化与投递失败的唯一出口。 */
  readonly onError: (error: unknown) => void
}

/**
 * 创建独立警报运行时。
 *
 * @param options - 共享运行时、存储与错误出口
 * @returns 与图表无关的警报运行时
 */
export function createAlertRuntime(options: AlertRuntimeOptions): Promise<AlertService> {
  return createAlertService({
    hub: options.runtime.calculation,
    definitions: options.runtime.definitions,
    store: options.store,
    aggregation: (symbol) =>
      options.runtime.data.defaultAggregation(
        symbol.instrument.source,
        symbol.instrument.marketModelId,
      ),
    acquireBars: (symbol) =>
      options.runtime.data.bars(symbol, {
        aggregation: options.runtime.data.defaultAggregation(
          symbol.instrument.source,
          symbol.instrument.marketModelId,
        ),
        initialBars: 500,
      }).dispose,
    clock: options.runtime.clock,
    onError: options.onError,
  })
}
