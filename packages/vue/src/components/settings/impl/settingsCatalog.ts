/** 设置窗口的统一目录：分组、页面、设置项 ID 与搜索元数据都在这里声明。 */
import { COLOR_PRESET_ITEMS, THEME_PRESETS } from '@363045841yyt/klinechart-core'
import { type ChartSettings, DEFAULT_SETTINGS } from '@363045841yyt/klinechart-core/config'
import type { AgentCopy } from '@vue-src/features/agent/agent-copy/impl/agent-copy.js'
import type { NavigatorGroup, NavigatorItemDescriptor } from '@vue-src/components/common/navigation/types.js'
import {
  IconBrain,
  IconCache,
  IconCandlestick,
  IconDataSource,
  IconFootprint,
  IconGauge,
  IconInfoCircle,
  IconKeyboard,
  IconLayoutSidebar,
  IconListDetails,
  IconPalette,
  IconSearch,
  IconTheme,
  IconTool,
} from '@vue-src/icons/index.js'
import type {
  AgentSettingsGroup,
  AgentSettingsPageId,
  ChartSettingsPage,
  SettingsPageId,
} from '../types.js'
import { resolveChartSettingsFieldGroups } from './chartSettingsManifest.js'

/** 配色页的主题切换行；页面与搜索目录共用同一份描述。 */
export const COLOR_THEME_ITEM = {
  id: 'theme',
  label: '主题',
  keywords: ['浅色', '深色', '明暗', '主题'],
} as const satisfies NavigatorItemDescriptor

const themeSetting = DEFAULT_SETTINGS.find((setting) => setting.path === 'theme')
if (!themeSetting) throw new Error('Missing theme setting declaration')

/** 主题页的明暗模式行；页面与搜索目录共用同一份描述。 */
export const THEME_MODE_ITEM = {
  id: 'mode',
  label: themeSetting.label,
  keywords: [
    '外观',
    '明暗',
    '自动',
    '跟随系统',
    '浅色',
    '深色',
    '白天',
    '夜间',
    'light',
    'dark',
    'auto',
    'system',
  ],
} as const satisfies NavigatorItemDescriptor

/** 缓存页的当前用量行；与容量字段共同构成缓存页的可定位设置项。 */
export const CACHE_USAGE_ITEM = {
  id: 'usage',
  label: '当前用量',
  keywords: ['缓存用量', '清理缓存', 'cache'],
} as const satisfies NavigatorItemDescriptor

/** Agent 界面页静态设置项的稳定 ID；标签由 AgentCopy 提供。 */
export const AGENT_INTERFACE_ITEM_IDS = {
  language: 'language',
  collapseReasoning: 'collapse-reasoning',
} as const

/** Agent 会话设置页静态设置项的稳定 ID；标签由 AgentCopy 提供。 */
export const AGENT_SESSION_ITEM_IDS = {
  titleModel: 'title-model',
} as const

/** 关于页可搜索的信息项；页面渲染和目录共用同一份 ID 与标签。 */
export const ABOUT_SETTING_ITEMS = {
  version: { id: 'version', label: '版本', keywords: ['version'] },
  github: { id: 'github', label: 'GitHub', keywords: ['github', '仓库', '源码'] },
  credits: {
    id: 'credits',
    label: '开源致谢',
    keywords: ['credits', 'license', '许可证', '第三方'],
  },
} as const satisfies Record<string, NavigatorItemDescriptor>

/**
 * 判断页面 ID 是否属于 Agent 设置页。
 *
 * @param page 当前目标页面 ID
 * @returns 是否为 Agent 设置页
 */
export function isAgentSettingsPageId(
  page: SettingsPageId | null | undefined,
): page is AgentSettingsPageId {
  return (
    page === 'agent-provider' ||
    page === 'agent-session' ||
    page === 'agent-tools' ||
    page === 'agent-interface' ||
    page === 'agent-web-search-provider'
  )
}

/** Agent 导航跟随 Agent 自身的界面语言，搜索项复用同一份文案。 */
export function agentSettingsGroups(text: AgentCopy): readonly AgentSettingsGroup[] {
  return [
    {
      id: 'agent',
      label: '智能体',
      pages: [
        {
          id: 'agent-provider',
          label: text.providerSettings,
          icon: IconBrain,
          keywords: ['provider', 'API', '模型', '提供商'],
          items: [],
        },
        {
          id: 'agent-session',
          label: text.sessionSettings,
          icon: IconListDetails,
          keywords: ['session', 'conversation', 'title', '会话', '标题', '总结', '模型'],
          items: [
            {
              id: AGENT_SESSION_ITEM_IDS.titleModel,
              label: text.titleModel,
              keywords: ['title', '标题', '总结', 'model', '模型'],
            },
          ],
        },
        {
          id: 'agent-tools',
          label: text.tools,
          icon: IconTool,
          keywords: ['tools', '工具'],
          items: [],
        },
        {
          id: 'agent-interface',
          label: text.interface,
          icon: IconLayoutSidebar,
          keywords: ['interface', '界面', 'language', '语言'],
          items: [
            {
              id: AGENT_INTERFACE_ITEM_IDS.language,
              label: text.language,
              keywords: ['language', '语言', 'locale'],
            },
            {
              id: AGENT_INTERFACE_ITEM_IDS.collapseReasoning,
              label: text.collapseReasoning,
              keywords: ['reasoning', '思考', '折叠'],
            },
          ],
        },
        {
          id: 'agent-web-search-provider',
          label: text.webSearch,
          icon: IconSearch,
          keywords: [
            'search',
            '搜索',
            'API',
            '提供商',
            'exa',
            'firecrawl',
            'parallel',
            'tavily',
            'tinyfish',
            'deepseek',
          ],
          items: [],
        },
      ],
    },
  ]
}

/** 图表字段页的可定位项直接派生自同一份可见字段投影。 */
function chartPageItems(
  page: ChartSettingsPage,
  settings: ChartSettings,
): NavigatorItemDescriptor[] {
  return resolveChartSettingsFieldGroups(page, settings).flatMap((group) =>
    group.fields.map((field) => ({
      id: field.path,
      label: field.label,
      keywords: [group.label],
    })),
  )
}

function marketGroup(settings: ChartSettings): NavigatorGroup<SettingsPageId> {
  return {
    id: 'market',
    label: '行情',
    pages: [
      {
        id: 'connections',
        label: '数据源',
        icon: IconDataSource,
        keywords: ['行情', '连接', 'provider', 'API'],
        items: [],
      },
      {
        id: 'cache',
        label: '缓存',
        icon: IconCache,
        keywords: ['cache'],
        items: [...chartPageItems('cache', settings), CACHE_USAGE_ITEM],
      },
    ],
  }
}

function chartGroup(settings: ChartSettings): NavigatorGroup<SettingsPageId> {
  return {
    id: 'chart',
    label: '图表',
    pages: [
      {
        id: 'main',
        label: '主图',
        icon: IconCandlestick,
        keywords: ['图表', '显示'],
        items: chartPageItems('main', settings),
      },
      {
        id: 'shortcuts',
        label: '快捷键',
        icon: IconKeyboard,
        keywords: ['keyboard', 'shortcut'],
        items: [],
      },
      {
        id: 'footprint',
        label: '足迹图',
        icon: IconFootprint,
        keywords: ['footprint'],
        items: chartPageItems('footprint', settings),
      },
    ],
  }
}

const appearanceGroup: NavigatorGroup<SettingsPageId> = {
  id: 'appearance',
  label: '外观',
  pages: [
    {
      id: 'theme',
      label: '主题',
      icon: IconTheme,
      keywords: ['外观', '明暗', '预设', 'theme', 'preset'],
      items: [
        THEME_MODE_ITEM,
        ...THEME_PRESETS.map((preset) => ({
          id: preset.id,
          label: preset.label,
          keywords: [preset.id, preset.description],
        })),
      ],
    },
    {
      id: 'colors',
      label: '配色',
      icon: IconPalette,
      keywords: ['颜色', 'color', 'theme'],
      items: [
        COLOR_THEME_ITEM,
        ...COLOR_PRESET_ITEMS.map((item) => ({
          id: item.key,
          label: item.label,
          keywords: [item.key],
        })),
      ],
    },
  ],
}

function experimentGroup(settings: ChartSettings): NavigatorGroup<SettingsPageId> {
  return {
    id: 'experiment',
    label: '实验',
    pages: [
      {
        id: 'performance',
        label: '性能',
        icon: IconGauge,
        keywords: ['performance'],
        items: chartPageItems('performance', settings),
      },
    ],
  }
}

const aboutGroup: NavigatorGroup<SettingsPageId> = {
  id: 'about',
  label: '关于',
  pages: [
    {
      id: 'about',
      label: '关于',
      icon: IconInfoCircle,
      keywords: ['版本', 'GitHub', '开源致谢', 'license'],
      items: [ABOUT_SETTING_ITEMS.version, ABOUT_SETTING_ITEMS.github, ABOUT_SETTING_ITEMS.credits],
    },
  ],
}

/**
 * 根据宿主可用能力组合设置分组；关于分组始终位于最后。
 *
 * @param options 图表宿主设置与 Agent 分组
 * @returns 按固定顺序排列的设置分组
 */
export function createSettingsGroups(options: {
  readonly chart?: ChartSettings
  readonly agentGroups?: readonly AgentSettingsGroup[]
}): readonly NavigatorGroup<SettingsPageId>[] {
  const groups: NavigatorGroup<SettingsPageId>[] = []
  if (options.chart) groups.push(marketGroup(options.chart), chartGroup(options.chart))
  if (options.agentGroups) groups.push(...options.agentGroups)
  if (options.chart) groups.push(appearanceGroup, experimentGroup(options.chart))
  groups.push(aboutGroup)
  return groups
}
