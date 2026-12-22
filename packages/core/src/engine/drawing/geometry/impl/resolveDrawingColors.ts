/**
 * 绘图颜色的唯一解释边界：边界归一化保存规范值，帧投影把 Token/别名解析成最终颜色。
 *
 * 帧投影、命中检测和几何计算共用同一份解析结果；形状层只拿到可渲染的颜色值，
 * 不再各自解析颜色格式。
 */

import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import { normalizeColorValue, type ScriptColorResolver } from '@/foundation/tokens/index.js'
import { mapDrawingParamColors, mapDrawingStyleColors } from '../../shape/colorFields.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { DrawingKind } from '../../types.js'

/** 把已解析样式、参数中的颜色字段解析为当前主题最终颜色。 */
export interface ResolvedDrawingColors {
  readonly style: DrawingStyle
  readonly params: Record<string, unknown>
}

/**
 * 解析绘图颜色表达式；字面量先规范化，再交给当前主题解析器。
 *
 * @param color 存储的颜色值
 * @param resolve 当前主题脚本颜色解析器
 * @returns 最终用于几何与渲染的颜色值
 */
function resolveColor(color: string, resolve: ScriptColorResolver): string {
  return resolve(normalizeColorValue(color))
}

/**
 * 把绘图样式和参数中的颜色解析成当前主题的真实色值。
 *
 * @param kind 图元类型
 * @param style 持久化样式
 * @param params 持久化参数
 * @param resolve 当前主题颜色解析器
 * @returns 已解析的样式与参数
 */
export function resolveDrawingColors(
  kind: DrawingKind,
  style: DrawingStyle,
  params: Readonly<Record<string, unknown>>,
  resolve: ScriptColorResolver,
): ResolvedDrawingColors {
  const type = requireDrawingType(kind)
  const transform = (color: string) => resolveColor(color, resolve)
  return {
    style: mapDrawingStyleColors(style, transform),
    params: mapDrawingParamColors(type, params, transform),
  }
}
