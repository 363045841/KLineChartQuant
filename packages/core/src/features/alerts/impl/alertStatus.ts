/**
 * 警报状态的唯一推导算法。
 *
 * 不落任何状态字段；UI 与列表都调用同一份函数，不在别处重复推导。
 * 频率优先使用实例设置，最近一次触发与执行失败由服务传入。
 */
import type { AlertFrequency, AlertRule, AlertStatus } from '../types.js'

/** 状态优先级：停用 > 已触发 > 已过期 > 执行失败 > 等待中。 */
export function alertStatus(
  rule: AlertRule,
  frequency: AlertFrequency | undefined,
  now: number,
  lastTriggeredAt?: number,
  lastError?: string,
): AlertStatus {
  if (!rule.enabled) return 'paused'
  // 脚本已不存在或未声明频率时，规则不可能再求值。
  if (frequency === undefined) return 'error'
  if ((rule.frequency ?? frequency) === 'once' && (rule.completedAt !== undefined || lastTriggeredAt !== undefined)) {
    return 'triggered'
  }
  if (rule.expiresAt !== undefined && now >= rule.expiresAt) return 'expired'
  if (lastError !== undefined) return 'error'
  return 'active'
}
