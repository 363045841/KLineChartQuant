/**
 * 指标计算提交的唯一出口：提交预览计算并把执行失败映射为可读错误。
 *
 * 图表实例与无图表读取共用这一份提交语义，调用方只负责解析定义与行情。
 */

import { INDICATOR_SERIES_ERROR_CODES, KLineChartError } from '@/errors.js'
import type {
  CalculationHub,
  CalculationRequest,
  CalculationResult,
  FeedKey,
} from '../calculation/index.js'

/**
 * 提交一次指标计算。
 *
 * @param hub 会话级计算中枢
 * @param feed 已注册的行情身份
 * @param request 已完成输入合并的计算请求
 * @param displayName 指标显示名，用于失败文案
 * @param signal 调用方取消信号
 * @returns 已提交的计算结果；执行失败抛出 `INDICATOR_COMPUTE_FAILED`
 */
export async function submitIndicatorRead(
  hub: CalculationHub,
  feed: FeedKey,
  request: CalculationRequest,
  displayName: string,
  signal: AbortSignal,
): Promise<CalculationResult> {
  const result = await hub.submit(feed, request, signal)
  if (result.error) {
    throw new KLineChartError(
      INDICATOR_SERIES_ERROR_CODES.COMPUTE_FAILED,
      `Indicator '${displayName}' failed: ${result.error.message}`,
    )
  }
  return result
}
