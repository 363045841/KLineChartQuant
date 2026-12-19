/** 线程通信端口：关联请求与响应并处理线程失效，不持有脚本会话状态。 */
import type { LogEvent } from '../../contracts/log.js'
import { SCRIPT_WORKER_PROTOCOL_ERROR_CODES, ScriptWorkerProtocolError } from '../../errors.js'
import {
  ScriptThreadFailure,
  type ScriptThread,
  type ScriptWorkerFailure,
  type ScriptWorkerRequest,
  type ScriptWorkerResponse,
} from '../types.js'

/** 单条物理线程的请求通道；失效后拒绝全部 pending 并通知宿主释放会话。 */
export interface ScriptThreadPort {
  readonly failure: ScriptThreadFailure | undefined
  request(message: ScriptWorkerRequest, transfer?: ArrayBuffer[]): Promise<ScriptWorkerResponse>
  dispose(cause?: Error): void
}

/**
 * 创建线程通信端口。
 *
 * @param thread - 宿主线程；Web Worker 或 worker_threads 适配后的端口
 * @param onOutput - 脚本输出回调
 * @param onStop - 线程失效后的状态释放回调
 * @returns 关闭前可复用的通信端口
 */
export function createScriptThreadPort(
  thread: ScriptThread,
  onOutput: (id: string, events: readonly LogEvent[]) => void,
  onStop: (failure: ScriptThreadFailure) => void,
): ScriptThreadPort {
  let failure: ScriptThreadFailure | undefined
  const pending = new Map<
    number,
    {
      resolve: (response: ScriptWorkerResponse) => void
      reject: (error: Error) => void
    }
  >()

  /** 把协议错误载荷还原成宿主侧错误类型，保留脚本诊断字段。 */
  function failureToError(payload: ScriptWorkerFailure): Error {
    if (payload.kind === 'protocol') {
      const error = new ScriptWorkerProtocolError(payload.code, payload.message)
      if (payload.stack !== undefined) error.stack = payload.stack
      return error
    }
    return Object.assign(new Error(payload.error.message), payload.error)
  }

  /** 线程失效：标记终态、终止线程、拒绝全部 pending，并通知所有者释放会话。 */
  function stop(cause: Error): void {
    if (failure) return
    const next = new ScriptThreadFailure(cause.message, { cause })
    failure = next
    thread.terminate()
    for (const request of pending.values()) request.reject(next)
    pending.clear()
    onStop(next)
  }

  /** 按请求 ID 完成调用；脚本输出直接转发，不影响请求匹配。 */
  thread.onMessage((data) => {
    if (failure) return
    const response = data as ScriptWorkerResponse
    if (response.type === 'output') {
      onOutput(response.id, response.events)
      return
    }
    const request = pending.get(response.requestId)
    if (!request) return
    pending.delete(response.requestId)
    if (response.type === 'error') {
      try {
        request.reject(failureToError(response.failure))
      } catch (cause) {
        const protocol = new ScriptWorkerProtocolError(
          SCRIPT_WORKER_PROTOCOL_ERROR_CODES.RESPONSE_INVALID,
          'Script Worker 错误响应格式不合法',
          { cause },
        )
        request.reject(protocol)
        stop(protocol)
      }
      return
    }
    request.resolve(response)
  })

  thread.onError((error) => stop(error))
  thread.onMessageError(() => stop(new Error('无法读取 Script Worker 消息')))

  return {
    get failure() {
      return failure
    },

    request(message, transfer = []) {
      if (failure) return Promise.reject(failure)
      return new Promise((resolve, reject) => {
        pending.set(message.requestId, { resolve, reject })
        try {
          thread.postMessage(message, transfer)
        } catch (error) {
          pending.delete(message.requestId)
          const cause = error instanceof Error ? error : new Error(String(error))
          reject(cause)
          stop(cause)
        }
      })
    },

    dispose(cause = new Error('Script Worker 已销毁')) {
      stop(cause)
    },
  }
}
