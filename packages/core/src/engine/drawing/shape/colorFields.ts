/** 绘图颜色字段遍历：边界归一化与渲染投影共用同一份 schema 查找。 */
import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import { DRAWING_STYLE_FIELDS } from './style.js'
import type { DrawingType } from './types.js'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 遍历形状声明的颜色样式字段并应用变换。
 *
 * @param style 已解析的绘图样式
 * @param transform 颜色字符串变换
 * @returns 有变化时返回新样式，否则保持原引用
 */
export function mapDrawingStyleColors(
  style: DrawingStyle,
  transform: (color: string) => string,
): DrawingStyle {
  let changed = false
  const next: DrawingStyle = { ...style }
  for (const field of Object.values(DRAWING_STYLE_FIELDS)) {
    if (field.kind !== 'color') continue
    const value = Reflect.get(style, field.path)
    if (typeof value !== 'string') continue
    const mapped = transform(value)
    if (mapped === value) continue
    Reflect.set(next, field.path, mapped)
    changed = true
  }
  return changed ? next : style
}

/**
 * 遍历形状参数中的颜色字段（含 levelList[].color）并应用变换。
 *
 * @param type 图元形状定义
 * @param params 已解析的形状参数
 * @param transform 颜色字符串变换
 * @returns 有变化时返回新参数对象，否则保持原引用
 */
export function mapDrawingParamColors(
  type: DrawingType,
  params: Readonly<Record<string, unknown>>,
  transform: (color: string) => string,
): Record<string, unknown> {
  let next: Record<string, unknown> | null = null
  const ensure = (): Record<string, unknown> => {
    next ??= { ...params }
    return next
  }

  for (const field of type.params.fields()) {
    if (!field.path.startsWith('params.')) continue
    const key = field.path.slice('params.'.length)
    if (field.kind === 'color') {
      const value = params[key]
      if (typeof value !== 'string') continue
      const mapped = transform(value)
      if (mapped !== value) ensure()[key] = mapped
      continue
    }
    if (field.kind !== 'levelList') continue
    const levels = params[key]
    if (!Array.isArray(levels)) continue
    let levelsChanged = false
    const nextLevels = levels.map((entry) => {
      if (!isRecord(entry)) return entry
      const color = entry.color
      if (typeof color !== 'string') return entry
      const mapped = transform(color)
      if (mapped === color) return entry
      levelsChanged = true
      return { ...entry, color: mapped }
    })
    if (levelsChanged) ensure()[key] = nextLevels
  }
  return next ?? params
}
