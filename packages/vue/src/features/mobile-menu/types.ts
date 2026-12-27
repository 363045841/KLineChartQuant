/** 移动端底部菜单契约：入口只显示图标，展开面板按分组列表渲染。 */
import type { Component } from 'vue'

/** 可展开菜单的稳定 ID；设置入口直接进入设置层，不在这组 ID 内。 */
export const MOBILE_MENU_IDS = ['indicators', 'drawings', 'more'] as const

/** 可展开菜单种类。 */
export type MobileMenuId = (typeof MOBILE_MENU_IDS)[number]

/**
 * 校验外部或历史快照传入的菜单 ID。
 *
 * @param value 待校验字符串
 * @returns 是否为已知的可展开菜单 ID
 */
export function isMobileMenuId(value: string): value is MobileMenuId {
  return MOBILE_MENU_IDS.some((id) => id === value)
}

/** 底部菜单动作 ID；数据构造与点击分发共用同一份标识。 */
export const MOBILE_MENU_ACTION = {
  INDICATOR_SELECT: 'indicator.select',
  INDICATOR_TEMPLATE: 'indicator.template',
  SCRIPT_EDITOR: 'script.editor',
  INDICATOR_CLEAR: 'indicator.clear',
  COMPARE: 'chart.compare',
  LAYOUT: 'chart.layout',
  FOOTPRINT: 'chart.footprint',
  SHAPE_PREFIX: 'chart.shape:',
  PROFILE_PREFIX: 'chart.profile:',
  UNDO: 'history.undo',
  REDO: 'history.redo',
  SCREENSHOT_DOWNLOAD: 'screenshot.download',
  SCREENSHOT_COPY: 'screenshot.copy',
  FULLSCREEN: 'view.fullscreen',
  COMMAND_PALETTE: 'command.palette',
  CONTINUOUS: 'drawing.continuous',
  GLOBAL_LOCK: 'drawing.lock-all',
  ALL_VISIBILITY: 'drawing.visibility-all',
  CLEAR_DRAWINGS: 'drawing.clear-all',
  DRAWING_TOOL_PREFIX: 'drawing.tool:',
  MAGNET_PREFIX: 'drawing.magnet:',
} as const

/** 菜单行；label 用于可见文字与无障碍名称，图标与文案保持同一行。 */
export interface MobileMenuItem {
  readonly id: string
  readonly label: string
  readonly icon: Component
  /** 右侧当前状态值，或为空的纯动作行。 */
  readonly value?: string
  /** 当前选中态（单选、开关或当前工具）。 */
  readonly selected?: boolean
  readonly disabled?: boolean
}

/** 菜单分组；分组样式复用 Navigator 的 navigator-group/navigator-group__title。 */
export interface MobileMenuGroup {
  readonly id: string
  readonly label: string
  readonly items: readonly MobileMenuItem[]
}

/** 一个底部菜单展开后的完整内容。 */
export interface MobileMenuContent {
  readonly label: string
  readonly groups: readonly MobileMenuGroup[]
}

/** 三个可展开菜单的内容映射。 */
export type MobileMenus = Readonly<Record<MobileMenuId, MobileMenuContent>>
