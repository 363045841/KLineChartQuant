/**
 * Agent 宿主 Worker 侧接入：SharedWorker 下每个 connect 端口对应一个页面会话，
 * DedicatedWorker 下只服务当前页面并直接使用全局消息通道。
 *
 * 两种模式复用同一套宿主接线：端口只负责收发消息，宿主仍然是唯一的 AgentHost 实例。
 */

import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { AgentRuntimeError } from '../../contracts/errors.js'
import { AgentHost } from '../../host/impl/agent-host.js'
import { isAgentClientMessage } from '../../host/protocol.js'
import type { AgentHostOptions } from '../../host/types.js'

/** 宿主侧最小端口契约：MessagePort 与 DedicatedWorker 全局作用域都满足。 */
interface AgentHostPort {
  postMessage(message: unknown): void
  onmessage: ((event: MessageEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
  start?(): void
}

/** DedicatedWorker 全局作用域中宿主实际使用的字段。 */
interface DedicatedWorkerScope extends EventTarget {
  postMessage(message: unknown): void
  onmessage: ((event: MessageEvent) => void) | null
  onmessageerror: ((event: MessageEvent) => void) | null
}

/** 校验当前全局对象具备 DedicatedWorker 的收发能力，避免把错误环境当成宿主运行。 */
function isDedicatedWorkerScope(value: unknown): value is DedicatedWorkerScope {
  return (
    typeof value === 'object' &&
    value !== null &&
    'postMessage' in value &&
    typeof value.postMessage === 'function' &&
    'onmessage' in value
  )
}

/** 取得当前 DedicatedWorker 作用域；不在 Worker 中时显式失败。 */
function requireDedicatedWorkerScope(): DedicatedWorkerScope {
  const scope: unknown = globalThis
  if (!isDedicatedWorkerScope(scope)) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.INVALID_PROTOCOL,
      'The Agent host must run inside a SharedWorker or DedicatedWorker.',
    )
  }
  return scope
}

/**
 * 把一个端口接入宿主。
 * @param host 宿主实例。
 * @param port 页面端口。
 * @param createId 客户端标识生成器。
 * @returns 分配给该页面的 clientId。
 */
function attachAgentHostPort(
  host: AgentHost,
  port: AgentHostPort,
  createId: () => string = () => crypto.randomUUID(),
): string {
  const clientId = createId()
  host.attachClient(clientId, (message) => port.postMessage(message))
  port.onmessage = (event: MessageEvent) => {
    if (!isAgentClientMessage(event.data)) {
      port.postMessage({
        kind: 'response',
        id: '',
        ok: false,
        error: new AgentRuntimeError(
          AGENT_RUNTIME_ERROR_CODES.INVALID_PAYLOAD,
          'Unsupported Agent host message.',
        ).toView(),
      })
      return
    }
    host.receive(clientId, event.data)
  }
  port.onmessageerror = () => host.detachClient(clientId)
  port.start?.()
  return clientId
}

/**
 * 在 SharedWorker 中启动宿主，并接受所有页面连接。
 * @param options 宿主依赖。
 * @returns 宿主实例，便于宿主自行关闭。
 */
export function startAgentHostInSharedWorker(options: AgentHostOptions): AgentHost {
  const host = new AgentHost(options)
  const scope: EventTarget = globalThis
  scope.addEventListener('connect', (event) => {
    if (!(event instanceof MessageEvent)) {
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.INVALID_PROTOCOL,
        'The Agent host received a non-port connect event.',
      )
    }
    for (const port of event.ports) attachAgentHostPort(host, port, options.createId)
  })
  return host
}

/**
 * 在 DedicatedWorker 中启动宿主，服务当前唯一页面。
 * @param options 宿主依赖。
 * @returns 宿主实例，便于宿主自行关闭。
 */
export function startAgentHostInDedicatedWorker(options: AgentHostOptions): AgentHost {
  const host = new AgentHost(options)
  const scope = requireDedicatedWorkerScope()
  const port: AgentHostPort = {
    onmessage: null,
    onmessageerror: null,
    postMessage: (message) => scope.postMessage(message),
  }
  attachAgentHostPort(host, port, options.createId)
  scope.onmessage = (event) => port.onmessage?.(event)
  scope.onmessageerror = (event) => port.onmessageerror?.(event)
  return host
}
