/**
 * 宿主网络能力契约：数据源传输由宿主注入，Android 走 Kotlin 宿主网络层，浏览器走原生 API。
 */
import type { EventStreamFactory } from '@363045841yyt/klinechart-core/market-data'

/** 宿主网络能力；生命周期归创建方所有。 */
export interface HostNetworkRuntime {
  readonly fetchImpl: typeof fetch
  readonly openEventStream: EventStreamFactory
  /** 取消在途请求与流并解除宿主通道订阅。 */
  dispose(): void
}
