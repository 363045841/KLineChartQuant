// 工作台与独立嵌入组件共用页面导航契约。
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/impl/agent-copy.js'
import {
  IconBrain,
  IconCache,
  IconCandlestick,
  IconDataSource,
  IconFootprint,
  IconGauge,
  IconKeyboard,
  IconLayoutSidebar,
  IconPalette,
  IconSearch,
  IconTheme,
  IconTool,
} from '@vue-src/icons/index.js'
import { type InjectionKey, provide, shallowReadonly, shallowRef } from 'vue'
import type { SettingsGroup } from '../types.js'

const marketGroup = {
  id: 'market',
  label: '行情',
  pages: [
    { id: 'connections', label: '数据源', icon: IconDataSource },
    { id: 'cache', label: '缓存', icon: IconCache },
  ],
} as const

const appearanceGroup = {
  id: 'appearance',
  label: '外观',
  pages: [
    { id: 'theme', label: '主题', icon: IconTheme },
    { id: 'colors', label: '配色', icon: IconPalette },
  ],
} as const

const chartGroup = {
  id: 'chart',
  label: '图表',
  pages: [
    { id: 'main', label: '主图', icon: IconCandlestick },
    { id: 'shortcuts', label: '快捷键', icon: IconKeyboard },
    { id: 'footprint', label: '足迹图', icon: IconFootprint },
  ],
} as const

const experimentGroup = {
  id: 'experiment',
  label: '实验',
  pages: [{ id: 'performance', label: '性能', icon: IconGauge }],
} as const

export type AgentSettingsPageId =
  'agent-provider' | 'agent-tools' | 'agent-interface' | 'agent-web-search-provider'
export type AgentSettingsGroup = SettingsGroup<AgentSettingsPageId>

/** Agent 导航跟随 Agent 自身的界面语言，网络搜索作为紧随其后的独立分组。 */
export function agentSettingsGroups(text: AgentCopy): readonly AgentSettingsGroup[] {
  return [
    {
      id: 'agent',
      label: '智能体',
      pages: [
        { id: 'agent-provider', label: text.providerSettings, icon: IconBrain },
        { id: 'agent-tools', label: text.tools, icon: IconTool },
        { id: 'agent-interface', label: text.interface, icon: IconLayoutSidebar },
      ],
    },
    {
      id: 'web-search',
      label: text.webSearch,
      pages: [{ id: 'agent-web-search-provider', label: text.providerSettings, icon: IconSearch }],
    },
  ]
}

export type SettingsPageId =
  | (typeof marketGroup.pages)[number]['id']
  | (typeof appearanceGroup.pages)[number]['id']
  | (typeof chartGroup.pages)[number]['id']
  | (typeof experimentGroup.pages)[number]['id']
  | AgentSettingsPageId

export const SETTINGS_NAVIGATION: InjectionKey<ReturnType<typeof useSettingsNavigation>> =
  Symbol('settings-navigation')

/** 根据宿主能力选择可用分组，保留工作台的固定顺序。 */
export function settingsGroups(chart: boolean, agentGroups?: readonly AgentSettingsGroup[]) {
  return [
    ...(chart ? [marketGroup, chartGroup] : []),
    ...(agentGroups ?? []),
    ...(chart ? [appearanceGroup, experimentGroup] : []),
  ]
}

/** 页面 ID 即弹窗的打开状态，跨入口跳转只写一次。 */
export function useSettingsNavigation() {
  const page = shallowRef<SettingsPageId | null>(null)

  /** 打开指定页，省略时打开主图，传 null 关闭设置。 */
  function openSettings(target: SettingsPageId | null = 'main'): void {
    page.value = target
  }

  return { page: shallowReadonly(page), openSettings }
}

/** 为工作台内的图表和 Agent 提供同一个设置入口。 */
export function provideSettingsNavigation() {
  const navigation = useSettingsNavigation()
  provide(SETTINGS_NAVIGATION, navigation)
  return navigation
}
