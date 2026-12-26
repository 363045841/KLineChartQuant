// 工作台与独立嵌入组件共用设置目标导航状态。
import { type InjectionKey, provide, shallowReadonly, shallowRef } from 'vue'
import type { SettingsTarget } from '../types.js'
import type { SettingsPageId } from './settingsCatalog.js'

export const SETTINGS_NAVIGATION: InjectionKey<ReturnType<typeof useSettingsNavigation>> =
  Symbol('settings-navigation')

/** 页面与设置项组成单一目标状态，跨入口跳转只写一次。 */
export function useSettingsNavigation() {
  const target = shallowRef<SettingsTarget<SettingsPageId> | null>(null)

  /** 打开指定目标，省略时打开主图，传 null 关闭设置。 */
  function openSettings(next: SettingsTarget<SettingsPageId> | null = { page: 'main' }): void {
    target.value = next
  }

  return { target: shallowReadonly(target), openSettings }
}

/** 为工作台内的图表和 Agent 提供同一个设置入口。 */
export function provideSettingsNavigation() {
  const navigation = useSettingsNavigation()
  provide(SETTINGS_NAVIGATION, navigation)
  return navigation
}
