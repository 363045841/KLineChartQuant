/**
 * Agent Worker 传输：页面与宿主之间的唯一通道。
 *
 * 优先使用 SharedWorker 让同 origin 多个标签页共享宿主；环境没有 SharedWorker 时
 * 回退到只属于当前页面的 DedicatedWorker。两种通道都走同一套消息协议。
 */

import {
  AGENT_HOST_PROTOCOL_VERSION,
  type AgentHostMessage,
  type AgentHostTransport,
  AgentRuntimeError,
  isAgentHostMessage,
} from '@363045841yyt/klinechart-agent-runtime/browser'
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'

/** 屏蔽 SharedWorker / DedicatedWorker 差异的最小消息通道。 */
interface WorkerChannel {
  postMessage(message: unknown): void
  setOnMessage(listener: (event: MessageEvent) => void): void
  addErrorListener(listener: (event: ErrorEvent) => void): void
  start(): void
}

/** 多标签共享宿主：端口来自 SharedWorker.port。 */
function createSharedWorkerChannel(): WorkerChannel {
  const worker = new SharedWorker(new URL('../agent-host.worker.ts', import.meta.url), {
    type: 'module',
    name: 'kq-agent-host',
  })
  return {
    postMessage: (message) => worker.port.postMessage(message),
    setOnMessage: (listener) => {
      worker.port.onmessage = listener
    },
    addErrorListener: (listener) => {
      worker.addEventListener('error', listener)
    },
    start: () => worker.port.start(),
  }
}

/** 单页面宿主：DedicatedWorker 自身就是消息端口。 */
function createDedicatedWorkerChannel(): WorkerChannel {
  const worker = new Worker(new URL('../agent-host.worker.ts', import.meta.url), {
    type: 'module',
    name: 'kq-agent-host',
  })
  return {
    postMessage: (message) => worker.postMessage(message),
    setOnMessage: (listener) => {
      worker.onmessage = listener
    },
    addErrorListener: (listener) => {
      worker.addEventListener('error', listener)
    },
    start: () => {},
  }
}

/** 根据运行环境创建通道；两者都没有时明确报错。 */
function createWorkerChannel(): WorkerChannel {
  if (typeof SharedWorker === 'function') return createSharedWorkerChannel()
  if (typeof Worker === 'function') return createDedicatedWorkerChannel()
  throw new AgentRuntimeError(
    AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
    'The Agent requires Worker or SharedWorker support, which this environment does not provide.',
    { recommendedAction: 'Open the workbench in a browser or WebView that supports Web Workers.' },
  )
}

/**
 * 连接 Agent 宿主 worker。
 * @returns 页面侧传输端口。
 */
export function connectAgentWorkerTransport(): AgentHostTransport {
  const channel = createWorkerChannel()
  const listeners = new Set<(message: AgentHostMessage) => void>()
  const errorListeners = new Set<(error: AgentRuntimeError) => void>()

  channel.setOnMessage((event: MessageEvent) => {
    if (!isAgentHostMessage(event.data)) {
      const error = new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.INVALID_PROTOCOL,
        'The Agent host sent an unsupported message.',
      )
      errorListeners.forEach((listener) => listener(error))
      return
    }
    listeners.forEach((listener) => listener(event.data))
  })
  // worker 脚本加载或启动失败时不会再有端口消息，这里把失败变成显式错误。
  channel.addErrorListener((event) => {
    const error = new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
      event.message || 'The Agent host worker failed to start.',
      { retryable: true, recommendedAction: 'Reload the page to restart the Agent host.' },
    )
    errorListeners.forEach((listener) => listener(error))
  })
  channel.start()

  // 页面关闭时主动断开：SharedWorker 宿主据此让该页面未完成的调用失败；
  // DedicatedWorker 会随页面结束，保留同样语义便于两种通道行为一致。
  globalThis.addEventListener('pagehide', () => {
    channel.postMessage({
      kind: 'detach',
      protocolVersion: AGENT_HOST_PROTOCOL_VERSION,
    })
  })

  return {
    post(message) {
      channel.postMessage(message)
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    onError(listener) {
      errorListeners.add(listener)
      return () => errorListeners.delete(listener)
    },
  }
}
