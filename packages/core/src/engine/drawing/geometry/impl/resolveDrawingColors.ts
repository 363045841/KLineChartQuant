/**
 * 绘图颜色的唯一解析边界：脚本别名与主题 Token 在这里换成实际色值。
 *
 * 帧投影与命中检测都调用几何，因此两条路径必须共用这一份解析；
 * 形状层只消费已解析颜色，允许对颜色做 alpha 合成。
 */

import type { DrawingStyle } from '@363045841yyt/klinechart-plot-contracts'
import type { DrawingKind } from '../../types.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { ScriptColorResolver } from '@/foundation/tokens/index.js'

/** 已解析的样式与参数；字段集合与输入一致。 */
export interface ResolvedDrawingColors {
  readonly style: DrawingStyle
  readonly params: Record<string, unknown>
}

/** 解析图元样式里的颜色：缺省的可选颜色保持缺省，不被补成默认值。 */
function resolveStyle(style: DrawingStyle, resolve: ScriptColorResolver): DrawingStyle {
  return {
    ...style,
    stroke: resolve(style.stroke),
    ...(style.fill === undefined ? {} : { fill: resolve(style.fill) }),
    ...(style.textColor === undefined ? {} : { textColor: resolve(style.textColor) }),
  }
}

/** 解析参数里的扁平颜色字段；非颜色字段原样保留。 */
function resolveParams(
  kind: DrawingKind,
  params: Record<string, unknown>,
  resolve: ScriptColorResolver,
): Record<string, unknown> {
  let next: Record<string, unknown> | null = null
  for (const field of requireDrawingType(kind).params.fields()) {
    if (field.kind !== 'color' || !field.path.startsWith('params.')) continue
    const key = field.path.slice('params.'.length)
    const value = params[key]
    if (typeof value !== 'string' || !value.startsWith('@')) continue
    next ??= { ...params }
    next[key] = resolve(value)
  }
  return next ?? params
}

/**
 * 把图元的样式与参数颜色解析成当前主题的实际色值。
 *
 * @param kind 图元种类；参数颜色字段由形状声明决定
 * @param style 持久化样式
 * @param params 持久化参数
 * @param resolve 当前主题的颜色解析器
 * @returns 已解析的样式与参数
 */
export function resolveDrawingColors(
  kind: DrawingKind,
  style: DrawingStyle,
  params: Record<string, unknown>,
  resolve: ScriptColorResolver,
): ResolvedDrawingColors {
  return {
    style: resolveStyle(style, resolve),
    params: resolveParams(kind, params, resolve),
  }
}
