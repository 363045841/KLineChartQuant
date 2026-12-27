/**
 * 底部菜单层派生：底部工具栏与展开面板共享同一份导航层投影，避免各自维护菜单开关。
 */
import type { NavigationLayer } from '@vue-src/features/navigation/index.js'
import type { MobileMenuId } from '../types.js'

/**
 * 从统一导航层栈读取最上方的底部菜单种类。
 *
 * @param layers 当前导航层栈
 * @returns 当前活动的底部菜单；未打开时为 null
 */
export function activeMobileMenuId(layers: readonly NavigationLayer[]): MobileMenuId | null {
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index]
    if (layer?.kind === 'mobileMenu') return layer.menu
  }
  return null
}
