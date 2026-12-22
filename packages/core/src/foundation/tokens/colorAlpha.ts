/** 绘图颜色透明度：所有颜色格式先经唯一颜色值解析器归一化，alpha 只存在于颜色值里。 */

import { alphaByte, parseAlphaColor } from './colorValue.js'

/**
 * 返回指定 alpha 的颜色；脚本别名保留别名后缀，其他颜色统一输出规范 hex + 两位 alpha。
 *
 * @param color 原颜色值
 * @param alpha 目标透明度，0..1；覆盖原颜色自带的 alpha
 * @returns 带两位 alpha 的规范颜色值
 */
export function withAlpha(color: string, alpha: number): string {
  const { base } = parseAlphaColor(color)
  return `${base}${alphaByte(alpha)}`
}

/**
 * 在颜色已有 alpha 上再乘一个系数；用于旧文档填充透明度的迁移。
 *
 * @param color 原颜色值
 * @param factor 透明度乘数，结果必须落在 0..1
 * @returns 带两位 alpha 的规范颜色值
 */
export function multiplyAlpha(color: string, factor: number): string {
  const { base, alpha } = parseAlphaColor(color)
  return `${base}${alphaByte(alpha * factor)}`
}
