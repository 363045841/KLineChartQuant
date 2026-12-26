/** 图表类设置页的字段分组与可见性投影；页面渲染和设置目录共用这一份声明。 */
import { FOOTPRINT_SHAPE } from '@363045841yyt/klinechart-core'
import {
  type ChartSettings,
  DEFAULT_SETTINGS,
  isSettingVisible,
  type SettingItem,
  type SettingKey,
} from '@363045841yyt/klinechart-core/config'

export const CHART_SETTINGS_PAGE_IDS = ['main', 'footprint', 'performance', 'cache'] as const
export type ChartSettingsPage = (typeof CHART_SETTINGS_PAGE_IDS)[number]

interface ChartSettingsFieldGroupDefinition {
  readonly id: string
  readonly label: string
  readonly fields: readonly SettingKey[]
}

/** 图表设置页的分组声明；字段标签由 DEFAULT_SETTINGS 提供，这里只负责分组与展示顺序。 */
const pageGroups: Readonly<
  Record<ChartSettingsPage, readonly ChartSettingsFieldGroupDefinition[]>
> = {
  main: [
    {
      id: 'display',
      label: '显示',
      fields: ['displayTimeZone', 'showGridLines', 'showLastPriceCountdown', 'tooltipPosition'],
    },
    {
      id: 'kline',
      label: 'K 线',
      fields: ['klineDensity', 'showTradingDaySeparator', 'isAsiaMarket'],
    },
    {
      id: 'render',
      label: '渲染',
      fields: ['rendererBackend'],
    },
  ],
  footprint: [
    {
      id: 'rows',
      label: '分行',
      fields: [
        'footprintRowMode',
        'footprintRowPeriod',
        'footprintTargetRows',
        'footprintTicksPerRow',
      ],
    },
    {
      id: 'metrics',
      label: '数值',
      fields: ['footprintImbalanceRatio', 'footprintMetric'],
    },
    {
      id: 'text',
      label: '显示',
      fields: ['footprintTextMode'],
    },
  ],
  performance: [
    {
      id: 'analysis',
      label: '性能分析',
      fields: ['enableCanvasProfiler'],
    },
  ],
  cache: [
    {
      id: 'capacity',
      label: '容量',
      fields: ['marketDataCacheMaxMiB'],
    },
  ],
}

const settingByPath: ReadonlyMap<string, SettingItem> = new Map<string, SettingItem>(
  DEFAULT_SETTINGS.map((field) => [field.path, field]),
)

/** 页面字段集合直接来自 pageGroups，避免页面分组与字段集合两处维护。 */
function resolveChartPageFields(page: ChartSettingsPage): readonly SettingItem[] {
  return pageGroups[page].flatMap((group) =>
    group.fields.map((path) => {
      const field = settingByPath.get(path)
      if (!field) throw new Error(`未在 DEFAULT_SETTINGS 中声明字段: ${path}`)
      return field
    }),
  )
}

const fieldsByPage: Readonly<Record<ChartSettingsPage, readonly SettingItem[]>> = {
  main: resolveChartPageFields('main'),
  footprint: resolveChartPageFields('footprint'),
  performance: resolveChartPageFields('performance'),
  cache: resolveChartPageFields('cache'),
}

export interface ChartSettingsFieldGroup {
  readonly id: string
  readonly label: string
  readonly fields: readonly SettingItem[]
}

/**
 * 判断页面 ID 是否属于图表字段编辑页。
 *
 * @param page 当前目标页面 ID
 * @returns 是否为图表字段页
 */
export function isChartSettingsPage(page: string | null | undefined): page is ChartSettingsPage {
  return page !== null && page !== undefined && Object.hasOwn(fieldsByPage, page)
}

/**
 * 返回图表设置页的全部字段，供当前页分组投影与重置使用。
 *
 * @param page 图表设置页 ID
 * @returns 该页字段清单
 */
export function getChartSettingsPageFields(page: ChartSettingsPage): readonly SettingItem[] {
  return fieldsByPage[page]
}

/**
 * 按当前设置值过滤可见字段并投影成分组视图模型。
 *
 * @param page 图表设置页 ID
 * @param settings 当前设置快照
 * @returns 只包含可见字段的分组
 */
export function resolveChartSettingsFieldGroups(
  page: ChartSettingsPage,
  settings: ChartSettings,
): ChartSettingsFieldGroup[] {
  // 足迹页编辑器按足迹形态独立判断字段可见性，不受主图当前形态影响。
  const context: ChartSettings =
    page === 'footprint' ? { ...settings, klineShape: FOOTPRINT_SHAPE } : settings
  const visibleFields = fieldsByPage[page].filter((field) => isSettingVisible(field, context))
  const fieldByPath = new Map(visibleFields.map((field) => [field.path, field]))
  return pageGroups[page].flatMap((group) => {
    const fields = group.fields.flatMap((path) => {
      const field = fieldByPath.get(path)
      return field ? [field] : []
    })
    return fields.length > 0 ? [{ id: group.id, label: group.label, fields }] : []
  })
}
