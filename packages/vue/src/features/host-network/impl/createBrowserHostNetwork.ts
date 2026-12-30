/**
 * 浏览器宿主网络适配器：直接使用页面全局 fetch 与 EventSource 作为传输实现。
 */
import type { EventStreamFactory } from '@363045841yyt/klinechart-core/market-data'
import type { HostNetworkRuntime } from '../types.js'

/** 浏览器事件流：Core 只声明契约，EventSource 属于浏览器宿主。 */
const openEventStream: EventStreamFactory = (url, handlers) => {
  const source = new EventSource(url)
  source.onopen = () => handlers.onOpen()
  source.onmessage = (event) => {
    if (typeof event.data === 'string') handlers.onData(event.data)
  }
  source.onerror = () => handlers.onError()
  return { close: () => source.close() }
}

/**
 * 创建浏览器宿主网络能力。
 *
 * @returns 使用页面原生 fetch / EventSource 的宿主网络运行时
 */
export function createBrowserHostNetwork(): HostNetworkRuntime {
  return {
    fetchImpl: (input, init) => globalThis.fetch(input, init),
    openEventStream,
    dispose() {
      // 浏览器传输由页面生命周期管理，没有宿主资源需要释放。
    },
  }
}
