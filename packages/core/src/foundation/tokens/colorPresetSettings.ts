/** 颜色预设覆盖契约：用户只保存路径化覆盖快照，解析与应用都由唯一颜色注册表驱动。 */
import { COLOR_PRESET_ITEMS, type ColorPresetKey } from './colorRegistry.js'
import { applyColorOverrides } from './colorRegistry.js'
import { normalizeColorValue } from './colorValue.js'
import { findThemePreset } from './presets/impl/themePresets.js'
import type { ThemePresetId } from './presets/types.js'
import type { ColorTokens, ColorValue } from './types.js'

export {
  COLOR_PRESET_GROUPS,
  COLOR_PRESET_ITEMS,
  type ColorPresetGroupId,
  type ColorPresetItem,
  type ColorPresetKey,
} from './colorRegistry.js'

export type ColorPresetThemeName = 'light' | 'dark'

export const COLOR_PRESET_STORAGE_KEY = 'kline-chart-color-presets'

export type ColorPresetOverrides = Partial<Record<ColorPresetKey, ColorValue>>

export interface ColorPresetSettings {
  preset?: ThemePresetId
  light?: ColorPresetOverrides
  dark?: ColorPresetOverrides
}

/** 判断外部配置是否为普通键值集合。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 过滤未知字段与空值，只保留注册表声明的颜色路径覆盖。 */
export function normalizeColorPresetSettings(value?: unknown): ColorPresetSettings {
  if (!isRecord(value)) return {}
  const result: ColorPresetSettings = {}
  const preset = findThemePreset(value.preset)
  if (preset) result.preset = preset.id
  for (const themeName of ['light', 'dark'] as const) {
    const source = value[themeName]
    if (!isRecord(source)) continue
    const clean: ColorPresetOverrides = {}
    for (const { key } of COLOR_PRESET_ITEMS) {
      const color = source[key]
      if (typeof color !== 'string' || !color.trim()) continue
      const normalized = normalizeColorValue(color)
      if (normalized.startsWith('@')) {
        throw new TypeError(`Color preset override must be a concrete color: ${key}`)
      }
      clean[key] = normalized
    }
    if (Object.keys(clean).length) result[themeName] = clean
  }
  return result
}

/** 生成新的颜色快照，按路径应用用户覆盖，不污染默认主题或其他实例。 */
export function applyColorPresetOverrides(
  colors: ColorTokens,
  themeName: ColorPresetThemeName,
  settings?: ColorPresetSettings,
): ColorTokens {
  const overrides = settings?.[themeName]
  if (!overrides || Object.keys(overrides).length === 0) return colors
  return applyColorOverrides(colors, overrides)
}
