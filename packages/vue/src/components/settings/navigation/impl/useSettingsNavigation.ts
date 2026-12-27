/** 设置导航 Vue 适配：唯一可写路由状态与 provide/inject 入口。 */
import { type InjectionKey, inject, provide, shallowReadonly, shallowRef } from 'vue'
import type { SettingsPageId, SettingsTarget } from '../../types.js'
import type { SettingsNavigation, SettingsRoute } from '../types.js'
import {
  backSettingsRoute,
  closedSettingsRoute,
  detailSettingsRoute,
  navigatorSettingsRoute,
} from './settingsRoute.js'

export const SETTINGS_NAVIGATION: InjectionKey<SettingsNavigation> = Symbol('settings-navigation')

/** 创建一份设置导航控制器；路由只通过显式动作同步写入。 */
export function useSettingsNavigation(): SettingsNavigation {
  const route = shallowRef<SettingsRoute>(closedSettingsRoute())

  function openRoot(): void {
    route.value = navigatorSettingsRoute()
  }

  function openDetail(target: SettingsTarget<SettingsPageId>): void {
    route.value = detailSettingsRoute(target)
  }

  function back(): void {
    route.value = backSettingsRoute(route.value)
  }

  function close(): void {
    route.value = closedSettingsRoute()
  }

  return { route: shallowReadonly(route), openRoot, openDetail, back, close }
}

/** 为当前组件树提供共享设置导航，供工作台内图表与 Agent 共用。 */
export function provideSettingsNavigation(): SettingsNavigation {
  const navigation = useSettingsNavigation()
  provide(SETTINGS_NAVIGATION, navigation)
  return navigation
}

/** 读取已提供的设置导航；缺失说明宿主接线不完整，直接显式失败。 */
export function injectSettingsNavigation(): SettingsNavigation {
  const navigation = inject(SETTINGS_NAVIGATION, null)
  if (!navigation) throw new Error('Settings navigation was not provided by the host')
  return navigation
}

/** 公共 openSettings 适配：省略打开根屏，传 null 关闭，传目标直接打开详情。 */
export function openSettingsTarget(
  navigation: SettingsNavigation,
  target?: SettingsTarget<SettingsPageId> | null,
): void {
  if (target === null) {
    navigation.close()
    return
  }
  if (target === undefined) {
    navigation.openRoot()
    return
  }
  navigation.openDetail(target)
}
