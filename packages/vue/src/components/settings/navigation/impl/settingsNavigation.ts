/**
 * 设置导航与统一导航服务的适配：设置层复用公共 Navigator 层规则，
 * 这里只保留设置宿主判定与设置专用打开入口。
 */
import { computed, inject, provide, type InjectionKey } from 'vue'
import {
  dismissNavigatorLayer,
  hasNavigatorLayer,
  navigatorLayerOf,
  pushNavigatorLayer,
  pushNavigatorRoot,
} from '@vue-src/components/common/navigation/impl/navigatorLayer.js'
import type { NavigatorTarget } from '@vue-src/components/common/navigation/types.js'
import { useNavigationService } from '@vue-src/features/navigation/index.js'
import type { NavigationLayer, NavigationService } from '@vue-src/features/navigation/types.js'
import type { SettingsPageId } from '../../types.js'

export type SettingsLayer = Extract<NavigationLayer, { kind: 'settings' }>

/** 记录当前子树是否已经渲染过 ApplicationSettings，避免 Agent 重复挂载设置弹窗。 */
const SETTINGS_HOST: InjectionKey<boolean> = Symbol('settings-host')

/** 由承载设置弹窗的入口提供信号，Agent 面板据此决定是否自建弹窗。 */
export function provideSettingsHost(): void {
  provide(SETTINGS_HOST, true)
}

/** 读取当前子树是否已由宿主提供设置弹窗。 */
export function hasSettingsHost(): boolean {
  return inject(SETTINGS_HOST, false)
}

/** 读取层栈中最上方的设置层。 */
export function settingsLayerOf(layers: readonly NavigationLayer[]): SettingsLayer | undefined {
  return navigatorLayerOf(layers, 'settings')
}

/**
 * 打开或关闭设置弹窗。
 *
 * @param navigation 统一导航服务
 * @param target 省略打开根层；目标压入目标页；null 关闭整个设置弹窗
 */
export function openSettings(
  navigation: NavigationService,
  target?: NavigatorTarget<SettingsPageId> | null,
): void {
  if (target === null) {
    dismissNavigatorLayer(navigation, 'settings')
    return
  }
  if (!hasNavigatorLayer(navigation.layers.value, 'settings')) {
    pushNavigatorRoot(navigation, 'settings')
  }
  if (target !== undefined) pushNavigatorLayer(navigation, 'settings', target)
}

/** 读取设置层与开关状态；关闭与返回统一走公共 Navigator 层操作。 */
export function useSettingsLayer() {
  const navigation = useNavigationService()
  const layer = computed(() => settingsLayerOf(navigation.layers.value))
  const isOpen = computed(() => layer.value !== undefined)
  const target = computed(() => layer.value?.target ?? null)
  /** 选择设置页面目标，压入设置层历史。 */
  function select(next: NavigatorTarget): void {
    pushNavigatorLayer(navigation, 'settings', next)
  }
  /** 从详情返回上一层；没有目标时由弹窗关闭。 */
  function back(): void {
    if (navigation.layers.value.length > 0) navigation.pop()
  }
  /** 关闭整个设置弹窗。 */
  function close(): void {
    dismissNavigatorLayer(navigation, 'settings')
  }
  return { navigation, layer, isOpen, target, select, back, close }
}
