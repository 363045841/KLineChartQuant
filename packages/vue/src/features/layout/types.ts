/**
 * 响应式布局契约：工作台根提供唯一视口布局模式，设置与脚本编辑器共享。
 */
import type { InjectionKey, Ref } from 'vue'

/** 视口布局模式；compact 用于窄屏单栏与全屏弹窗，wide 用于宽屏双栏与居中弹窗。 */
export type LayoutMode = 'compact' | 'wide'

/** 视口布局服务；模式由唯一 resize 监听派生。 */
export interface LayoutModeService {
  readonly mode: Readonly<Ref<LayoutMode>>
}

/** 布局模式注入键。 */
export const LAYOUT_MODE: InjectionKey<LayoutModeService> = Symbol('layout-mode')

/** 视口宽度不超过该值时使用 compact 布局。 */
export const COMPACT_LAYOUT_MAX_WIDTH = 719
