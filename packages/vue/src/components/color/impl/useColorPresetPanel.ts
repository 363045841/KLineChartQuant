/** 颜色预设面板 composable：一次解析主题颜色并提交完整设置快照。 */
import type { ColorPresetKey, ColorPresetSettings } from '@363045841yyt/klinechart-core'
import { normalizeColorPresetSettings, resolveThemeColors } from '@363045841yyt/klinechart-core'
import { computed } from 'vue'
import type { ColorPresetPanelProps } from '../types.js'
import {
  buildColorPresetGroups,
  resetColorPresetTheme,
  setColorPresetValue,
} from './colorPresetView.js'

/**
 * 连接颜色预设面板与设置源；所有设置写入通过 emit 提交完整快照。
 *
 * @param props 面板输入（当前设置、编辑主题、市场约定）
 * @param emitSettings 提交新设置快照
 * @returns 分组视图模型与颜色覆盖/重置操作
 */
export function useColorPresetPanel(
  props: ColorPresetPanelProps,
  emitSettings: (value: ColorPresetSettings) => void,
) {
  const normalizedSettings = computed(() => normalizeColorPresetSettings(props.colorPresetSettings))
  /** 每个主题色只解析一次；条目视图复用同一份最终颜色。 */
  const resolvedColors = computed(() =>
    resolveThemeColors(props.editingTheme, props.isAsiaMarket, normalizedSettings.value),
  )
  const groups = computed(() => buildColorPresetGroups(resolvedColors.value))

  /**
   * 覆盖当前编辑主题的单个颜色，其他字段保持不变。
   *
   * @param key 颜色 Token 键
   * @param value 新颜色值
   */
  function setColorValue(key: ColorPresetKey, value: string): void {
    emitSettings(setColorPresetValue(normalizedSettings.value, props.editingTheme, key, value))
  }

  /** 清除当前编辑主题的全部覆盖，另一主题和预设选择保持不变。 */
  function resetCurrentThemeColors(): void {
    emitSettings(resetColorPresetTheme(normalizedSettings.value, props.editingTheme))
  }

  return { groups, setColorValue, resetCurrentThemeColors }
}
