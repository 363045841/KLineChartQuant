// 通用设置窗口的页面、分组与目标地址契约。
import type { Component } from 'vue'

/** 页面内可搜索、可定位的单个设置项。 */
export interface SettingsItemDescriptor {
  /** 页面内稳定 ID，对应 DOM 的 data-settings-item。 */
  readonly id: string
  /** 当前界面语言下的设置项标签。 */
  readonly label: string
  /** 仅用于搜索匹配的补充词。 */
  readonly keywords?: readonly string[]
}

/** 设置窗口中的一个详情页及其可定位设置项。 */
export interface SettingsPageDescriptor<Page extends string = string> {
  readonly id: Page
  readonly label: string
  readonly icon: Component
  readonly keywords?: readonly string[]
  readonly items: readonly SettingsItemDescriptor[]
}

/** 导航中的一组设置页面。 */
export interface SettingsGroup<Page extends string = string> {
  readonly id: string
  readonly label: string
  readonly pages: readonly SettingsPageDescriptor<Page>[]
}

/** 图表字段设置页 ID。 */
export const CHART_SETTINGS_PAGE_IDS = ['main', 'footprint', 'performance', 'cache'] as const

export type ChartSettingsPage = (typeof CHART_SETTINGS_PAGE_IDS)[number]

/** Agent 设置页 ID。 */
export const AGENT_SETTINGS_PAGE_IDS = [
  'agent-provider',
  'agent-tools',
  'agent-interface',
  'agent-web-search-provider',
] as const

export type AgentSettingsPageId = (typeof AGENT_SETTINGS_PAGE_IDS)[number]

/** Agent 设置分组。 */
export type AgentSettingsGroup = SettingsGroup<AgentSettingsPageId>

/** 全部设置页面 ID。 */
export const SETTINGS_PAGE_IDS = [
  ...CHART_SETTINGS_PAGE_IDS,
  'connections',
  'shortcuts',
  'theme',
  'colors',
  'about',
  ...AGENT_SETTINGS_PAGE_IDS,
] as const

export type SettingsPageId = (typeof SETTINGS_PAGE_IDS)[number]

/** 校验运行时设置页面 ID。 */
export function isSettingsPageId(value: string): value is SettingsPageId {
  return SETTINGS_PAGE_IDS.some((id) => id === value)
}

/** 设置弹窗的完整目标：页面级或页面内具体设置项。 */
export interface SettingsTarget<Page extends string = string> {
  readonly page: Page
  readonly item?: string
}
