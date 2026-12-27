/**
 * 设置界面与统一导航服务的适配。
 *
 * 设置弹窗的根屏和详情页都表现为 settings 层；当前路由由层栈派生，
 * 不再维护独立的设置路由状态或 back/close 方法。
 */
import { computed, inject, provide, type InjectionKey } from 'vue'
import { useNavigationService } from '@vue-src/features/navigation/index.js'
import type { NavigationLayer, NavigationService } from '@vue-src/features/navigation/types.js'
import type { SettingsPageId, SettingsTarget } from '../../types.js'

export type SettingsLayer = Extract<NavigationLayer, { kind: 'settings' }>

/** 宿主是否已经渲染共享 ApplicationSettings 的注入标记。 */
const SETTINGS_HOST: InjectionKey<boolean> = Symbol('settings-host')

/** 由渲染 ApplicationSettings 的宿主提供，避免 Agent 面板重复渲染设置壳。 */
export function provideSettingsHost(): void {
  provide(SETTINGS_HOST, true)
}

/** 当前子树是否已有祖先渲染 ApplicationSettings。 */
export function hasSettingsHost(): boolean {
  return inject(SETTINGS_HOST, false)
}

/**
 * 读取层栈中最上方的设置层。
 * @param layers 当前导航层栈。
 * @returns 设置层；未打开设置时返回 undefined。
 */
export function settingsLayerOf(
  layers: readonly NavigationLayer[],
): SettingsLayer | undefined {
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index]
    if (layer?.kind === 'settings') return layer
  }
  return undefined
}

/**
 * 打开设置根屏或详情页；null 表示关闭整个设置界面。
 * @param navigation 统一导航服务。
 * @param target 省略打开根屏，传目标打开详情页，传 null 关闭设置。
 */
export function openSettings(
  navigation: NavigationService,
  target?: SettingsTarget<SettingsPageId> | null,
): void {
  if (target === null) {
    if (navigation.layers.value.some((layer) => layer.kind === 'settings')) {
      navigation.dismiss('settings')
    }
    return
  }
  if (!navigation.layers.value.some((layer) => layer.kind === 'settings')) {
    navigation.push({ kind: 'settings' })
  }
  if (target !== undefined) navigation.push({ kind: 'settings', target })
}

/**
 * 读取设置界面派生状态与打开动作。
 * @returns 只读层、可见性与打开入口；关闭动作直接走导航服务的 pop/dismiss。
 */
export function useSettingsLayer() {
  const navigation = useNavigationService()
  const layer = computed(() => settingsLayerOf(navigation.layers.value))
  const isOpen = computed(() => layer.value !== undefined)
  const target = computed(() => layer.value?.target)
  return { navigation, layer, isOpen, target }
}
