/**
 * Android 宿主网络适配器：通过 kcqShell 协议让 Kotlin 代发 HTTP 与 SSE，WebView 不直连明文端点。
 */
import type { EventStreamFactory, EventStreamHandlers } from '@363045841yyt/klinechart-core/market-data'
import { obtainAndroidHostChannel } from '@vue-src/features/host-bridge/impl/createAndroidHostChannel.js'
import type { AndroidShellBridge } from '@vue-src/features/host-bridge/types.js'
import type { HostNetworkRuntime } from '../types.js'
import {
  encodeHttpAbortMessage,
  encodeHttpRequestMessage,
  encodeStreamCloseMessage,
  encodeStreamOpenMessage,
  parseHostNetworkMessage,
} from './networkProtocol.js'

/** 在途单次请求；settle 前按 requestId 关联宿主回执。 */
interface PendingFetch {
  readonly resolve: (response: Response) => void
  readonly reject: (reason: unknown) => void
  readonly removeAbortListener: () => void
}

/** 活跃事件流；ended 后不再响应迟到消息，也不重复发送关闭命令。 */
interface PendingStream {
  readonly handlers: EventStreamHandlers
  ended: boolean
}

/**
 * 校验 fetch 输入并取出生效 URL；只接受本库传输实际传入的字符串或 URL。
 *
 * @param input - fetch 输入
 * @returns 目标 URL 字符串
 */
function readFetchUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  if (input instanceof URL) return input.href
  return input.url
}

/**
 * 把 fetch 正文收窄为协议支持的文本；不支持的类型在边界显式失败，不做隐式转换。
 *
 * @param body - fetch init.body
 * @returns 文本正文或 undefined
 */
function readFetchBody(body: BodyInit | null | undefined): string | undefined {
  if (body === undefined || body === null) return undefined
  if (typeof body === 'string') return body
  if (body instanceof URLSearchParams) return body.toString()
  throw new TypeError('Host fetch only supports string request bodies')
}

/**
 * 创建 Android 宿主网络适配器。
 *
 * @param bridge - WebView 注入的消息对象
 * @returns 宿主网络运行时，dispose 时取消在途请求并解除通道订阅
 */
export function createAndroidHostNetwork(bridge: AndroidShellBridge): HostNetworkRuntime {
  const channel = obtainAndroidHostChannel(bridge)
  const pendingFetches = new Map<string, PendingFetch>()
  const streams = new Map<string, PendingStream>()
  let requestSequence = 0
  let disposed = false

  /** 生成在单页生命周期内唯一的请求标识；HTTP 请求与 SSE 流共用同一序号避免冲突。 */
  function nextRequestId(prefix: string): string {
    requestSequence += 1
    return `${prefix}-${requestSequence}`
  }

  /** 把宿主回执分发到对应的在途请求或事件流；未知或越界回执直接忽略。 */
  function handleMessage(data: unknown): void {
    const event = parseHostNetworkMessage(data)
    if (!event) return
    if (event.type === 'http.response') {
      const pending = pendingFetches.get(event.requestId)
      if (!pending) return
      pendingFetches.delete(event.requestId)
      pending.removeAbortListener()
      try {
        const body =
          event.status === 204 || event.status === 205 || event.status === 304 ? null : event.body
        pending.resolve(new Response(body, { status: event.status, statusText: event.statusText }))
      } catch (error) {
        pending.reject(error)
      }
      return
    }
    if (event.type === 'http.error') {
      const pending = pendingFetches.get(event.requestId)
      if (!pending) return
      pendingFetches.delete(event.requestId)
      pending.removeAbortListener()
      // network 保留 fetch 原生网络错误的 TypeError 语义，让传输层执行既定的单次重试策略。
      pending.reject(
        event.kind === 'network' ? new TypeError(event.message) : new Error(event.message),
      )
      return
    }
    const stream = streams.get(event.requestId)
    if (!stream) return
    if (event.type === 'stream.opened') {
      stream.handlers.onOpen()
      return
    }
    if (event.type === 'stream.data') {
      stream.handlers.onData(event.data)
      return
    }
    streams.delete(event.requestId)
    stream.ended = true
    stream.handlers.onError()
  }

  const unsubscribe = channel.subscribe(handleMessage)

  const fetchImpl: typeof fetch = (input, init) =>
    new Promise<Response>((resolve, reject) => {
      if (disposed) {
        reject(new Error('Host network runtime is disposed'))
        return
      }
      const url = readFetchUrl(input)
      const method = (init?.method ?? 'GET').toUpperCase()
      const headers: Record<string, string> = {}
      if (init?.headers !== undefined) {
        new Headers(init.headers).forEach((value, name) => {
          headers[name] = value
        })
      }
      let body: string | undefined
      try {
        body = readFetchBody(init?.body)
      } catch (error) {
        reject(error)
        return
      }
      const signal = init?.signal ?? undefined
      if (signal?.aborted === true) {
        reject(signal.reason)
        return
      }
      const requestId = nextRequestId('http')
      const onAbort = (): void => {
        const pending = pendingFetches.get(requestId)
        if (!pending) return
        pendingFetches.delete(requestId)
        pending.removeAbortListener()
        try {
          channel.postMessage(encodeHttpAbortMessage(requestId))
        } catch {
          // 桥已失效时宿主连接会随页面销毁收敛；调用方仍需收到取消结果。
        }
        reject(signal?.reason)
      }
      const removeAbortListener = (): void => {
        signal?.removeEventListener('abort', onAbort)
      }
      pendingFetches.set(requestId, { resolve, reject, removeAbortListener })
      signal?.addEventListener('abort', onAbort, { once: true })
      try {
        channel.postMessage(encodeHttpRequestMessage(requestId, url, method, headers, body))
      } catch (error) {
        pendingFetches.delete(requestId)
        removeAbortListener()
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })

  const openEventStream: EventStreamFactory = (url, handlers) => {
    if (disposed) {
      handlers.onError()
      return { close: () => {} }
    }
    const requestId = nextRequestId('stream')
    const stream: PendingStream = { handlers, ended: false }
    streams.set(requestId, stream)
    try {
      channel.postMessage(encodeStreamOpenMessage(requestId, url))
    } catch {
      streams.delete(requestId)
      stream.ended = true
      handlers.onError()
      return { close: () => {} }
    }
    return {
      close() {
        if (stream.ended) return
        stream.ended = true
        streams.delete(requestId)
        try {
          channel.postMessage(encodeStreamCloseMessage(requestId))
        } catch {
          // 页面或宿主已经失效时无需再通知关闭。
        }
      },
    }
  }

  return {
    fetchImpl,
    openEventStream,
    dispose() {
      if (disposed) return
      disposed = true
      for (const [requestId, pending] of [...pendingFetches]) {
        pendingFetches.delete(requestId)
        pending.removeAbortListener()
        try {
          channel.postMessage(encodeHttpAbortMessage(requestId))
        } catch {
          // 通道已失效时宿主连接会随页面销毁收敛。
        }
        pending.reject(new DOMException('Host network runtime is disposed', 'AbortError'))
      }
      for (const [requestId, stream] of [...streams]) {
        streams.delete(requestId)
        stream.ended = true
        try {
          channel.postMessage(encodeStreamCloseMessage(requestId))
        } catch {
          // 通道已失效时宿主连接会随页面销毁收敛。
        }
      }
      unsubscribe()
    },
  }
}
