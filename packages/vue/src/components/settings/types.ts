/** 设置领域页面 ID 与通用 Navigator 类型复用；页面、分组、条目契约统一定义在公共 Navigator。 */
import type { NavigatorGroup } from '@vue-src/components/common/navigation/types.js'

/** 图表字段页面的稳定 ID。 */
export const CHART_SETTINGS_PAGE_IDS = ['main', 'footprint', 'performance', 'cache'] as const

export type ChartSettingsPage = (typeof CHART_SETTINGS_PAGE_IDS)[number]

/** Agent 设置页面 ID。 */
export const AGENT_SETTINGS_PAGE_IDS = [
  'agent-provider',
  'agent-session',
  'agent-tools',
  'agent-interface',
  'agent-web-search-provider',
] as const

export type AgentSettingsPageId = (typeof AGENT_SETTINGS_PAGE_IDS)[number]

/** Agent 设置分组直接使用公共 Navigator 分组契约。 */
export type AgentSettingsGroup = NavigatorGroup<AgentSettingsPageId>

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

/** 运行时校验设置页面 ID。 */
export function isSettingsPageId(value: string): value is SettingsPageId {
  return SETTINGS_PAGE_IDS.some((id) => id === value)
}
