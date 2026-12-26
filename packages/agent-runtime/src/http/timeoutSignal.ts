// 合并调用方取消信号与单次请求超时信号，供 Provider 与网络搜索共享 HTTP 传输使用。
export interface TimeoutSignal {
  readonly signal: AbortSignal
  readonly timedOut: () => boolean
  readonly cleanup: () => void
}

/**
 * 创建受父级取消信号约束的单次请求超时信号。
 *
 * @param parent 调用方提供的取消信号
 * @param timeoutMs 单次请求超时毫秒数
 * @param timeoutMessage 超时原因文案
 * @returns 合并信号、超时状态读取函数与资源清理函数
 */
export function createTimeoutSignal(
  parent: AbortSignal | undefined,
  timeoutMs: number,
  timeoutMessage: string,
): TimeoutSignal {
  const controller = new AbortController()
  let timeout = false
  const abortFromParent = () => controller.abort(parent?.reason)
  if (parent?.aborted) abortFromParent()
  else parent?.addEventListener('abort', abortFromParent, { once: true })
  // 使用独立控制器区分调用方取消和主动超时。
  const timer = setTimeout(() => {
    timeout = true
    controller.abort(new DOMException(timeoutMessage, 'TimeoutError'))
  }, timeoutMs)
  return {
    signal: controller.signal,
    timedOut: () => timeout,
    cleanup: () => {
      clearTimeout(timer)
      parent?.removeEventListener('abort', abortFromParent)
    },
  }
}
