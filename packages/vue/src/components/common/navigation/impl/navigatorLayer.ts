/** Navigator 导航层适配：设置与指标弹窗共用同一套层查找、跳转、返回与关闭规则。 */
import { isIndicatorSelectorPage } from '@vue-src/components/indicator/types.js'
import { isSettingsPageId } from '@vue-src/components/settings/types.js'
import type { NavigationLayer, NavigationService } from '@vue-src/features/navigation/types.js'
import type { NavigatorLayerKind, NavigatorTarget } from '../types.js'

/** 从栈顶向下查找指定种类的 Navigator 层。 */
export function navigatorLayerOf(
  layers: readonly NavigationLayer[],
  kind: 'settings',
): Extract<NavigationLayer, { kind: 'settings' }> | undefined
/** 从栈顶向下查找指定种类的 Navigator 层。 */
export function navigatorLayerOf(
  layers: readonly NavigationLayer[],
  kind: 'indicatorSelector',
): Extract<NavigationLayer, { kind: 'indicatorSelector' }> | undefined
/** 从栈顶向下查找指定种类的 Navigator 层。 */
export function navigatorLayerOf(
  layers: readonly NavigationLayer[],
  kind: NavigatorLayerKind,
): NavigationLayer | undefined
export function navigatorLayerOf(
  layers: readonly NavigationLayer[],
  kind: NavigatorLayerKind,
): NavigationLayer | undefined {
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index]
    if (layer?.kind === kind) return layer
  }
  return undefined
}

/** 指定 Navigator 层当前是否打开。 */
export function hasNavigatorLayer(
  layers: readonly NavigationLayer[],
  kind: NavigatorLayerKind,
): boolean {
  return navigatorLayerOf(layers, kind) !== undefined
}

/** 读取指定 Navigator 层当前目标；根层或未打开时返回 null。 */
export function navigatorLayerTarget(
  layers: readonly NavigationLayer[],
  kind: NavigatorLayerKind,
): NavigatorTarget | null {
  const layer = navigatorLayerOf(layers, kind)
  if (!layer || !('target' in layer) || !layer.target) return null
  return { ...layer.target }
}

/** 校验并推送一个 Navigator 目标层，页面身份由各自领域的运行时守卫负责。 */
export function pushNavigatorLayer(
  navigation: NavigationService,
  kind: NavigatorLayerKind,
  target: NavigatorTarget,
): void {
  if (kind === 'settings') {
    if (!isSettingsPageId(target.page)) {
      throw new Error(`Unknown settings page: ${target.page}`)
    }
    navigation.push(
      target.item
        ? { kind: 'settings', target: { page: target.page, item: target.item } }
        : { kind: 'settings', target: { page: target.page } },
    )
    return
  }
  if (!isIndicatorSelectorPage(target.page)) {
    throw new Error(`Unknown indicator selector page: ${target.page}`)
  }
  navigation.push(
    target.item
      ? { kind: 'indicatorSelector', target: { page: target.page, item: target.item } }
      : { kind: 'indicatorSelector', target: { page: target.page } },
  )
}

/** 推送不带目标的 Navigator 根层；compact 下根层展示 Navigator，不展示详情。 */
export function pushNavigatorRoot(
  navigation: NavigationService,
  kind: NavigatorLayerKind,
): void {
  if (kind === 'settings') navigation.push({ kind: 'settings' })
  else navigation.push({ kind: 'indicatorSelector' })
}

/** 关闭指定 Navigator 层及其上方所有层；不存在时保持幂等。 */
export function dismissNavigatorLayer(
  navigation: NavigationService,
  kind: NavigatorLayerKind,
): void {
  if (hasNavigatorLayer(navigation.layers.value, kind)) navigation.dismiss(kind)
}
