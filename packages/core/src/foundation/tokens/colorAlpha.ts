/** 绘图颜色透明度的唯一实现：alpha 只存在于颜色值里，不再有第二份透明度字段。 */

import { parseScriptColor } from '@363045841yyt/klinechart-plot-contracts'

/** 把 0..1 的 alpha 转成两位十六进制；越界值直接报错，不静默裁剪。 */
function alphaByte(alpha: number): string {
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) {
    throw new TypeError(`Alpha must be finite and between 0 and 1: ${alpha}`)
  }
  return Math.round(alpha * 255)
    .toString(16)
    .padStart(2, '0')
}

/** 解析颜色里已有的 alpha；没有后缀时视为不透明。 */
function parsed(value: string): { base: string; alpha: number } {
  const color = parseScriptColor(value)
  if (color.kind === 'alias') return { base: `@${color.alias}`, alpha: color.alpha ? parseInt(color.alpha, 16) / 255 : 1 }
  const css = color.value
  if (/^#[0-9a-f]{3}$/i.test(css)) {
    const [r, g, b] = css.slice(1).split('')
    return { base: `#${r}${r}${g}${g}${b}${b}`, alpha: 1 }
  }
  if (/^#[0-9a-f]{6}$/i.test(css)) return { base: css, alpha: 1 }
  if (/^#[0-9a-f]{8}$/i.test(css)) {
    return { base: css.slice(0, 7), alpha: parseInt(css.slice(7), 16) / 255 }
  }
  throw new TypeError(`Unsupported drawing color: ${value}`)
}

/**
 * 返回指定 alpha 的颜色；脚本别名、十六进制颜色都支持。
 *
 * CSS 命名色无法承载 alpha，直接报错，避免透明度静默丢失。
 */
export function withAlpha(color: string, alpha: number): string {
  const { base } = parsed(color)
  return `${base}${alphaByte(alpha)}`
}

/** 在颜色已有 alpha 上再乘一个系数；用于旧文档填充透明度的迁移。 */
export function multiplyAlpha(color: string, factor: number): string {
  const { base, alpha } = parsed(color)
  return `${base}${alphaByte(alpha * factor)}`
}
