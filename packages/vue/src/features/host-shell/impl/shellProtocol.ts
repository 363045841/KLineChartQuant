/**
 * 宿主桥协议 v1：校验 Kotlin 发回的状态快照并编码 Web 发往宿主的命令。
 */
import type { ShellStateMessage } from '../types.js'

export const SHELL_PROTOCOL_VERSION = 1

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 解析并校验宿主状态消息；任何版本不符或字段类型错误都直接拒绝。
 *
 * @param raw - 消息事件携带的原始数据
 * @returns 归一化后的状态消息，或 null 表示忽略
 */
export function parseShellStateMessage(raw: unknown): ShellStateMessage | null {
  if (typeof raw !== 'string') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return null
  }
  if (!isRecord(parsed)) return null
  if (parsed.v !== SHELL_PROTOCOL_VERSION || parsed.type !== 'state') return null
  if (!isRecord(parsed.state)) return null
  if (typeof parsed.state.fullscreen !== 'boolean') return null
  const requestId = parsed.requestId
  if (requestId !== undefined && typeof requestId !== 'string') return null
  return {
    v: 1,
    type: 'state',
    state: { fullscreen: parsed.state.fullscreen },
    ...(requestId === undefined ? {} : { requestId }),
  }
}

/** 编码页面就绪握手；宿主收到后回发当前完整状态快照。 */
export function encodeShellReadyMessage(): string {
  return JSON.stringify({ v: SHELL_PROTOCOL_VERSION, type: 'ready' })
}

/**
 * 编码绝对状态命令；不使用 toggle，避免重复或乱序请求产生相反结果。
 *
 * @param requestId - 请求标识，宿主会在对应状态回执中原样返回
 * @param enabled - 期望进入或退出全屏
 * @returns 协议 JSON 字符串
 */
export function encodeShellSetFullscreenMessage(requestId: string, enabled: boolean): string {
  return JSON.stringify({
    v: SHELL_PROTOCOL_VERSION,
    type: 'fullscreen.set',
    requestId,
    enabled,
  })
}
