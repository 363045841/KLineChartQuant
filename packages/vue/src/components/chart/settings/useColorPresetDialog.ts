/** 颜色预设弹窗状态：打开时编辑当前生效主题，颜色变更立即提交给上层应用。 */
import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'
import { ref, watch } from 'vue'

export interface ColorPresetDialogContext {
  /** 当前生效的明暗主题，弹窗打开时据此初始化编辑目标。 */
  readonly effectiveTheme: 'light' | 'dark'
}

/**
 * 管理颜色预设弹窗的开关、编辑主题与立即应用回调。
 *
 * @param props 当前生效主题
 * @param apply 应用新颜色预设快照的回调
 * @returns 弹窗开关、当前编辑主题与颜色变更处理器
 */
export function useColorPresetDialog(
  props: ColorPresetDialogContext,
  apply: (settings: ColorPresetSettings) => void,
) {
  const open = ref(false)
  const editingTheme = ref<ColorPresetThemeName>(props.effectiveTheme)
  watch(open, (next) => {
    if (next) editingTheme.value = props.effectiveTheme
  })

  /** 提交颜色预设快照；父级负责更新草稿并立即应用。 */
  function update(settings: ColorPresetSettings): void {
    apply(settings)
  }

  return { open, editingTheme, update }
}
