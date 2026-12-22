// 主题预设：所有颜色都由 DTCG 生成，运行时只做主题装配，不维护第二份映射。
import type { ColorTokens, Theme } from '../../types.js'
import { darkTheme } from '../../theme-dark.js'
import { lightTheme } from '../../theme-light.js'
import { DEFAULT_THEME_PRESET, type ThemePreset } from '../types.js'
import {
  exchangeColors,
  quantColors,
  terminalColors,
  zenColors,
} from './presetColors.js'

/** 基础主题 + 生成的预设颜色装配出完整 Theme。 */
function createPresetScheme(base: Theme, colors: ColorTokens, id: string): Theme {
  return { ...base, name: `${id}-${base.name}`, colors }
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  {
    id: 'pro',
    label: 'Pro · 专业',
    description: '原版基底 · 数据优先',
    schemes: { dark: darkTheme, light: lightTheme },
  },
  {
    id: 'exchange',
    label: 'Exchange · 交易',
    description: '分层面板 · 琥珀强调',
    schemes: {
      dark: createPresetScheme(darkTheme, exchangeColors.dark, 'exchange'),
      light: createPresetScheme(lightTheme, exchangeColors.light, 'exchange'),
    },
  },
  {
    id: 'terminal',
    label: 'Terminal · 终端',
    description: '冷灰面板 · 高对比边框',
    schemes: {
      dark: createPresetScheme(darkTheme, terminalColors.dark, 'terminal'),
      light: createPresetScheme(lightTheme, terminalColors.light, 'terminal'),
    },
  },
  {
    id: 'zen',
    label: 'Zen · 极简',
    description: '灰绿表面 · 极弱网格',
    schemes: {
      dark: createPresetScheme(darkTheme, zenColors.dark, 'zen'),
      light: createPresetScheme(lightTheme, zenColors.light, 'zen'),
    },
  },
  {
    id: 'quant',
    label: 'Quant · 研究',
    description: '多色指标 · 研究工作台',
    schemes: {
      dark: createPresetScheme(darkTheme, quantColors.dark, 'quant'),
      light: createPresetScheme(lightTheme, quantColors.light, 'quant'),
    },
  },
]

/** 根据外部标识查找预设，用于配置归一化。 */
export function findThemePreset(id: unknown): ThemePreset | undefined {
  return THEME_PRESETS.find((preset) => preset.id === id)
}

/** 未选择风格时保留现有基础主题，明暗偏好不受风格切换影响。 */
export function resolveBaseTheme(mode: 'light' | 'dark', id: unknown = DEFAULT_THEME_PRESET) {
  return findThemePreset(id)?.schemes[mode] ?? (mode === 'dark' ? darkTheme : lightTheme)
}
