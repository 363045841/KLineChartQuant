/**
 * 侧边面板导航动作：侧栏壳与移动端顶部菜单共用同一份面板层切换规则。
 */
import type { NavigationLayer, NavigationService } from '@vue-src/features/navigation/index.js'

/**
 * 从导航层栈读取当前展开的面板 id。
 *
 * @param layers 当前导航层栈
 * @returns 面板层 id；未打开时为 null
 */
export function activeSidePanelId(layers: readonly NavigationLayer[]): string | null {
  for (let index = layers.length - 1; index >= 0; index -= 1) {
    const layer = layers[index]
    if (layer?.kind === 'panel') return layer.panelId
  }
  return null
}

/**
 * 打开/切换/关闭面板层；同一 id 再次触发关闭，顶层为面板时原位替换。
 *
 * @param navigation 统一导航服务
 * @param panelId 目标面板 id
 */
export function toggleSidePanel(navigation: NavigationService, panelId: string): void {
  if (activeSidePanelId(navigation.layers.value) === panelId) {
    navigation.dismiss('panel')
    return
  }
  const top = navigation.layers.value.at(-1)
  if (top?.kind === 'panel') navigation.replace({ kind: 'panel', panelId })
  else navigation.push({ kind: 'panel', panelId })
}
