/** 颜色预设面板的纯投影与设置快照更新，不依赖 Vue 或 DOM。 */
import {
  COLOR_PRESET_GROUPS,
  COLOR_PRESET_ITEMS,
  getColorToken,
  normalizeColorPresetSettings,
  type ColorPresetGroupId,
  type ColorPresetKey,
  type ColorPresetSettings,
  type ColorPresetThemeName,
  type ColorTokens,
} from '@363045841yyt/klinechart-core'

export interface ColorPresetItemView {
  readonly key: ColorPresetKey
  readonly label: string
  readonly value: string
}

export interface ColorPresetGroupView {
  readonly id: ColorPresetGroupId
  readonly label: string
  readonly items: readonly ColorPresetItemView[]
}

/**
 * 把 core 的分组/条目契约与当前主题的最终颜色投影成面板视图模型。
 *
 * @param colors 当前主题最终颜色 Token（已含预设、市场约定与用户覆盖）
 * @returns 按分组顺序排列的颜色条目，每个条目携带当前色值
 */
export function buildColorPresetGroups(colors: ColorTokens): ColorPresetGroupView[] {
  return COLOR_PRESET_GROUPS.map((group) => ({
    id: group.id,
    label: group.label,
    items: COLOR_PRESET_ITEMS.filter((item) => item.group === group.id).map((item) => ({
      key: item.key,
      label: item.label,
      value: getColorToken(colors, item.key),
    })),
  }))
}

/**
 * 写入单个颜色覆盖，保留其他主题、UI 覆盖与预设选择。
 *
 * @param settings 当前颜色预设设置
 * @param themeName 要修改的主题
 * @param key 要覆盖的颜色 Token
 * @param value 新的颜色值
 * @returns 更新后的完整设置快照
 */
export function setColorPresetValue(
  settings: ColorPresetSettings | undefined,
  themeName: ColorPresetThemeName,
  key: ColorPresetKey,
  value: string,
): ColorPresetSettings {
  const current = normalizeColorPresetSettings(settings)
  return {
    ...current,
    [themeName]: {
      ...current[themeName],
      [key]: value,
    },
  }
}

/**
 * 清除指定主题的全部颜色覆盖，保留预设选择与另一个主题。
 *
 * @param settings 当前颜色预设设置
 * @param themeName 要重置的主题
 * @returns 移除该主题覆盖后的完整设置快照
 */
export function resetColorPresetTheme(
  settings: ColorPresetSettings | undefined,
  themeName: ColorPresetThemeName,
): ColorPresetSettings {
  const next = { ...normalizeColorPresetSettings(settings) }
  delete next[themeName]
  return next
}
