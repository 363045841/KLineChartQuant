/** 指标选择器与统一导航服务的适配：打开/关闭统一走 History 根层。 */
import type { NavigationService } from '@vue-src/features/navigation/types.js'

/** 当前是否存在指标选择器层。 */
export function hasIndicatorSelectorLayer(navigation: NavigationService): boolean {
  return navigation.layers.value.some((layer) => layer.kind === 'indicatorSelector')
}

/** 打开指标选择器根层；已打开时保持幂等。 */
export function openIndicatorSelector(navigation: NavigationService): void {
  if (!hasIndicatorSelectorLayer(navigation)) navigation.push({ kind: 'indicatorSelector' })
}

/** 关闭指标选择器及其上方所有层。 */
export function closeIndicatorSelector(navigation: NavigationService): void {
  if (hasIndicatorSelectorLayer(navigation)) navigation.dismiss('indicatorSelector')
}
