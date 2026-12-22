// 公共颜色模块的输入契约。
import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'

export interface ColorPickerProps {
  modelValue: string
  label: string
  disabled?: boolean
  /** 选择常用主题色时保留 Token 引用；颜色预设编辑器需要具体色值时关闭。 */
  preserveTokens?: boolean
}

/** 颜色预设面板的输入契约；设置归父组件所有，面板只提交完整快照。 */
export interface ColorPresetPanelProps {
  colorPresetSettings: ColorPresetSettings | undefined
  editingTheme: ColorPresetThemeName
  isAsiaMarket?: boolean
}

export interface ScreenEyeDropper {
  open(options: { signal: AbortSignal }): Promise<{ sRGBHex: string }>
}

// 色相范围为 0–360，饱和度、明度和透明度范围为 0–1。
export interface PickerColor {
  hue: number
  saturation: number
  brightness: number
  alpha: number
}

declare global {
  interface Window {
    EyeDropper?: new () => ScreenEyeDropper
  }
}
