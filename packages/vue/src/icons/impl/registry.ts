/** 图标注册表：从 Core 图标规格创建 Vue 组件，与 `KlcIcon.vue` 分离以避免循环导入。 */
import { KLC_ALL_ICON_SPECS } from '@363045841yyt/klinechart-core/icons'
import type { Component } from 'vue'
import { createKlcIconComponent } from './createIconComponent.js'

/** 全局图标 ID -> Vue 组件映射。 */
export const KLC_ICONS: Readonly<Record<string, Component>> = Object.freeze(
  Object.fromEntries(KLC_ALL_ICON_SPECS.map((spec) => [spec.id, createKlcIconComponent(spec)])),
)

/** 按图标 ID 安全获取 Vue 组件。 */
export function getKlcIconComponent(id: string): Component | undefined {
  return KLC_ICONS[id]
}

/** 按图标 ID 获取 Vue 组件；缺失时显式报错，不做静默 fallback。 */
export function requireKlcIconComponent(id: string): Component {
  const comp = KLC_ICONS[id]
  if (!comp) {
    throw new Error(`[klc-vue-icons] 未注册的图标 ID: "${id}"`)
  }
  return comp
}
