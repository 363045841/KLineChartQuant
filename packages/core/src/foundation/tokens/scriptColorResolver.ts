/**
 * 脚本颜色的唯一解释层：`@token:path` 与 `Color.*` 别名都映射到唯一颜色注册表。
 *
 * 别名由 plot-contracts 声明，色值由 tokens SSOT 提供；解析是 ColorTokens 的纯函数：换主题后必须用新的
 * ColorTokens 重新创建解析器，不要跨主题缓存结果。
 */

import { parseScriptColor } from '@363045841yyt/klinechart-plot-contracts'

import { getColorToken, scriptColorTokenPath } from './colorRegistry.js'
import { camelToKebab } from './themeToCssVars.js'
import type { ColorTokens } from './types.js'

/** 把脚本颜色（Token 路径、别名或 CSS 字面量）解析成渲染可用的颜色字符串。 */
export type ScriptColorResolver = (value: string) => string

/** 从脚本颜色表达式取出对应的唯一 Token 路径；CSS 字面量返回 null。 */
function colorExpressionPath(value: string): string | null {
  if (value.startsWith('@token:')) return value.slice('@token:'.length)
  if (!value.startsWith('@')) return null
  const parsed = parseScriptColor(value)
  if (parsed.kind === 'css' || parsed.alpha !== '') return null
  return scriptColorTokenPath(parsed.alias)
}

/**
 * 按给定主题创建解析器。
 *
 * @param colors 当前主题的颜色 Token，路径与别名都从这里取值
 * @returns 解析函数；CSS 字面量原样返回，Token/别名替换成主题色并保留 alpha 后缀
 */
export function createScriptColorResolver(colors: ColorTokens): ScriptColorResolver {
  return (value) => {
    if (value.startsWith('@token:')) return getColorToken(colors, value.slice('@token:'.length))
    const parsed = parseScriptColor(value)
    if (parsed.kind === 'css') return parsed.value
    const base = getColorToken(colors, scriptColorTokenPath(parsed.alias))
    return `${base}${parsed.alpha}`
  }
}

/**
 * 把脚本颜色表达式转成当前主题的 CSS 变量引用。
 *
 * @param value 颜色表达式；不是无 alpha 的主题颜色引用时返回 null
 * @returns 形如 `var(--klc-color-foreground)` 的引用，或 null
 */
export function scriptColorTokenCssVar(value: string): string | null {
  const path = colorExpressionPath(value)
  if (path === null || path.length === 0) return null
  return `var(--klc-color-${path.split('.').map(camelToKebab).join('-')})`
}
