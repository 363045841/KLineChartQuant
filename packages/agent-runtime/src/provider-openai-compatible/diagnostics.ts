// Provider 脱敏诊断出口：日志汇失败不能改变请求语义。

import type { ProviderDiagnostic } from './types.js'

/** 接收 Provider 生命周期诊断的回调类型。 */
export type ProviderDiagnosticSink = (diagnostic: ProviderDiagnostic) => void

/**
 * 安全投递一条诊断，隔离日志汇异常。
 *
 * @param sink 可选诊断出口。
 * @param diagnostic 已脱敏的诊断记录。
 */
export function emitProviderDiagnostic(
  sink: ProviderDiagnosticSink | undefined,
  diagnostic: ProviderDiagnostic,
): void {
  if (!sink) return
  try {
    sink(diagnostic)
  } catch {
    // 诊断只是观测旁路，不能让日志实现异常改变 Provider 请求结果。
  }
}

/**
 * 默认诊断出口：输出脱敏结构化记录到宿主控制台。
 *
 * @param diagnostic 已脱敏的诊断记录。
 */
export function logProviderDiagnostic(diagnostic: ProviderDiagnostic): void {
  console.debug('[agent-provider]', diagnostic)
}
