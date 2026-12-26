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
export type ChartSettingsPage = 'main' | 'footprint' | 'performance' | 'cache'

/** Agent 设置页 ID。 */
export type AgentSettingsPageId =
  | 'agent-provider'
  | 'agent-tools'
  | 'agent-interface'
  | 'agent-web-search-provider'

/** Agent 设置分组。 */
export type AgentSettingsGroup = SettingsGroup<AgentSettingsPageId>

/** 全部设置页面 ID。 */
export type SettingsPageId =
  | ChartSettingsPage
  | 'connections'
  | 'shortcuts'
  | 'theme'
  | 'colors'
  | 'about'
  | AgentSettingsPageId

/** 设置弹窗的完整目标：页面级或页面内具体设置项。 */
export interface SettingsTarget<Page extends string = string> {
  readonly page: Page
  readonly item?: string
}
