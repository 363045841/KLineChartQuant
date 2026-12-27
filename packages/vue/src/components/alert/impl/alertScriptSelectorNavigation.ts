/** 警报脚本选择弹窗的导航层适配：打开/关闭统一走 History。 */
import type { NavigationLayer, NavigationService } from '@vue-src/features/navigation/types.js'

/** 当前是否存在警报脚本选择层。 */
export function hasAlertScriptSelectorLayer(layers: readonly NavigationLayer[]): boolean {
  return layers.some((layer) => layer.kind === 'alertScriptSelector')
}

/** 打开警报脚本选择弹窗；重复打开保持幂等。 */
export function openAlertScriptSelectorLayer(navigation: NavigationService): void {
  if (hasAlertScriptSelectorLayer(navigation.layers.value)) return
  navigation.push({ kind: 'alertScriptSelector' })
}

/** 关闭警报脚本选择弹窗；不存在时幂等。 */
export function closeAlertScriptSelectorLayer(navigation: NavigationService): void {
  if (hasAlertScriptSelectorLayer(navigation.layers.value)) navigation.dismiss('alertScriptSelector')
}
