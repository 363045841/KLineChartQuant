/**
 * 脚本引擎错误码。
 *
 * 错误码集中声明，业务代码引用具名常量而不是散落的字符串字面量。
 */

/** 脚本引擎错误码常量。 */
const SCRIPT_ERROR_CODES = {
  /** Plot 输出了正无穷大或负无穷大。 */
  INFINITE_PLOT_VALUE: 'SCRIPT_INFINITE_PLOT_VALUE',
  /** 脚本源码编译失败。 */
  COMPILE_FAILED: 'SCRIPT_COMPILE_FAILED',
  /** 脚本逐 bar 执行时抛出异常。 */
  RUN_FAILED: 'SCRIPT_RUN_FAILED',
} as const

/** 脚本编译或运行失败，携带阶段与原始信息。 */
export class ScriptExecutionError extends Error {
  readonly code:
    | (typeof SCRIPT_ERROR_CODES)['COMPILE_FAILED']
    | (typeof SCRIPT_ERROR_CODES)['RUN_FAILED']

  /** 按阶段生成诊断，message 为虚拟机返回的原始信息。 */
  constructor(phase: 'compile' | 'run', message: string) {
    super(`脚本${phase === 'compile' ? '编译' : '运行'}失败：${message}`)
    this.name = 'ScriptExecutionError'
    this.code =
      phase === 'compile' ? SCRIPT_ERROR_CODES.COMPILE_FAILED : SCRIPT_ERROR_CODES.RUN_FAILED
  }
}

/** Plot 输出错误，携带输出身份与 bar 位置供宿主展示。 */
export class ScriptPlotError extends Error {
  readonly code = SCRIPT_ERROR_CODES.INFINITE_PLOT_VALUE

  /** 为无穷大的绘图输出生成诊断，barIndex 使用从零开始的下标。 */
  constructor(
    readonly plotName: string,
    readonly barIndex: number,
  ) {
    super(`Plot '${plotName}' 在第 ${barIndex + 1} 根 K 线的结果为无穷大，可能存在除 0 运算`)
    this.name = 'ScriptPlotError'
  }
}

/** Script Worker 协议错误码常量；只在末尾追加，不改已有值。 */
export const SCRIPT_WORKER_PROTOCOL_ERROR_CODES = {
  /** 请求引用的脚本会话尚未安装。 */
  SESSION_MISSING: 'SCRIPT_WORKER_SESSION_MISSING',
  /** 行情增量补丁形状或基线不合法。 */
  INVALID_PATCH: 'SCRIPT_WORKER_INVALID_PATCH',
  /** 请求类型不在协议允许范围内。 */
  INVALID_REQUEST: 'SCRIPT_WORKER_INVALID_REQUEST',
  /** 响应类型与请求期望不匹配。 */
  RESPONSE_MISMATCH: 'SCRIPT_WORKER_RESPONSE_MISMATCH',
  /** 响应数据无法按协议解包。 */
  RESPONSE_INVALID: 'SCRIPT_WORKER_RESPONSE_INVALID',
} as const

/** Script Worker 协议错误码。 */
export type ScriptWorkerProtocolErrorCode =
  (typeof SCRIPT_WORKER_PROTOCOL_ERROR_CODES)[keyof typeof SCRIPT_WORKER_PROTOCOL_ERROR_CODES]

/** Worker 会话与线程协议被破坏时抛出的不变量错误；宿主据此终止线程并重建槽位。 */
export class ScriptWorkerProtocolError extends Error {
  readonly code: ScriptWorkerProtocolErrorCode

  /** 按具名错误码构造协议错误，message 说明被破坏的具体不变量。 */
  constructor(code: ScriptWorkerProtocolErrorCode, message: string, options?: ErrorOptions) {
    super(message, options)
    this.name = 'ScriptWorkerProtocolError'
    this.code = code
  }
}
