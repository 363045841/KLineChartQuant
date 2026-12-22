/**
 * Asia-market (Chinese) colour convention helper.
 *
 * Asian markets traditionally use **red for "up"** (bull) and **green
 * for "down"** (bear) — the reverse of the Western convention.
 *
 * {@link withAsiaMarketColors} takes any {@link Theme} and returns a new
 * Theme with all bull/bear colour pairs swapped, so the caller only needs
 * a single boolean (`isAsiaMarket`) to switch conventions at runtime.
 *
 * {@link resolveThemeColors} is a convenience for renderers that currently
 * hard-code `theme === 'dark' ? darkTheme.colors : lightTheme.colors`.
 *
 * Usage:
 * ```ts
 * import { resolveThemeColors } from '.'
 *
 * const colors = resolveThemeColors(context.theme, context.isAsiaMarket)
 * ```
 */

import { applyColorPresetOverrides, type ColorPresetSettings } from './colorPresetSettings.js'
import { swapColorPairs } from './colorRegistry.js'
import { foundationTokens } from './foundation.js'
import { resolveBaseTheme } from './presets/impl/themePresets.js'
import type { ColorTokens, Theme } from './types.js'

/**
 * Swap all bull/bear colour pairs in a Theme so that "up" (bull) uses
 * the formerly "down" (bear) colour and vice versa.
 *
 * @param theme — the base Theme (Western convention)
 * @returns a **new** Theme object; the original is not mutated.
 */
export function withAsiaMarketColors(theme: Theme): Theme {
  return { ...theme, colors: swapColorPairs(theme.colors) }
}

/**
 * Resolve a theme name + optional Asia-market flag into concrete
 * {@link ColorTokens}.
 *
 * Renderers replace this pattern:
 * ```ts
 * const colors = theme === 'dark' ? darkTheme.colors : lightTheme.colors
 * ```
 * with:
 * ```ts
 * const colors = resolveThemeColors(theme, isAsiaMarket)
 * ```
 */
export function resolveTheme(
  themeName: 'light' | 'dark',
  isAsiaMarket?: boolean,
  colorPresetSettings?: ColorPresetSettings,
): Theme {
  const base = resolveBaseTheme(themeName, colorPresetSettings?.preset)
  const active = isAsiaMarket ? withAsiaMarketColors(base) : base
  return {
    ...active,
    colors: applyColorPresetOverrides(active.colors, themeName, colorPresetSettings),
    // v2 基础 Token 按明暗模式挂载；Phase 1 中与预设无关，不改变任何既有颜色。
    foundation: foundationTokens[themeName],
  }
}

/** 渲染器保留原有颜色接口，与 UI 使用同一主题解析流程。 */
export function resolveThemeColors(
  themeName: 'light' | 'dark',
  isAsiaMarket?: boolean,
  colorPresetSettings?: ColorPresetSettings,
): ColorTokens {
  return resolveTheme(themeName, isAsiaMarket, colorPresetSettings).colors
}
