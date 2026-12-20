/**
 * SSE 传输：把宿主事件流接入统一连接状态机。
 *
 * 传输的职责只有三条：按请求打开连接、把 `data:` 解析成帧、上报自身失败或远端结束。
 * 所有者主动 close() 是静默取消，不产生 onClose；重连时机只由连接状态机决定。
 */
import type { EventStream, EventStreamFactory, StreamTransport, StreamTransportFactory } from '../types.js'
import { buildStreamUrl, parseStreamFrame } from './protocol.js'

/**
 * 创建 SSE 传输工厂。
 *
 * @param openEventStream - 宿主事件流；浏览器为 EventSource，Node 为 fetch 流
 * @param baseUrl - 数据源生效地址的读取函数，装配时确定、建连时求值
 * @returns 供连接状态机使用的传输工厂
 */
export function createSseTransport(
  openEventStream: EventStreamFactory,
  baseUrl: () => string,
): StreamTransportFactory {
  return (request, handlers): StreamTransport => {
    let stream: EventStream | null = null
    let closed = false

    /** 释放宿主事件流，不负责上报关闭事实。 */
    const releaseStream = (): void => {
      const current = stream
      stream = null
      current?.close()
    }

    /** 传输自身失败：释放宿主流并上报一次可重试关闭。 */
    const fail = (message: string): void => {
      if (closed) return
      closed = true
      releaseStream()
      handlers.onClose({ retryable: true, message })
    }

    return {
      open() {
        if (closed) return
        const created = openEventStream(buildStreamUrl(request, baseUrl()), {
          onOpen: () => {
            if (!closed) handlers.onOpen()
          },
          onData: (data) => {
            if (closed || data === '' || data.startsWith(':')) return
            try {
              handlers.onFrame(parseStreamFrame(JSON.parse(data) as unknown))
            } catch (error) {
              // 解析失败意味着与协议失去同步：关闭并重连，而不是带着错误语义继续消费。
              fail(
                `Stream protocol error: ${error instanceof Error ? error.message : String(error)}`,
              )
            }
          },
          onError: () => {
            if (!closed) fail('SSE transport error')
          },
        })
        // 打开阶段的同步失败可能已经结束传输，此时不能留下悬挂的宿主事件流。
        if (closed) {
          created.close()
          return
        }
        stream = created
      },
      close() {
        if (closed) return
        closed = true
        releaseStream()
      },
    }
  }
}
