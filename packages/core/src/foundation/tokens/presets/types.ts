// 命名主题的契约：预设只调整配色，间距、字号与动效沿用基础主题。
import type { Theme } from '../types.js'

export type ThemePresetId = 'pro' | 'exchange' | 'terminal' | 'zen' | 'quant'

export const DEFAULT_THEME_PRESET: ThemePresetId = 'pro'

export interface ThemePreset {
  readonly id: ThemePresetId
  readonly label: string
  readonly description: string
  /** 明暗变体不携带市场方向，沿用独立的亚洲市场开关。 */
  readonly schemes: Readonly<Record<'light' | 'dark', Theme>>
}
