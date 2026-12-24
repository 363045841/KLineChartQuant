// 图表与缓存设置以同一份字段草稿暂存，确认时一次提交。

import { FOOTPRINT_SHAPE } from '@363045841yyt/klinechart-core'
import {
  type ChartSettings,
  DEFAULT_SETTINGS,
  isSettingVisible,
  normalizeSettings,
  resolveSettingDefault,
  writeSetting,
} from '@363045841yyt/klinechart-core/config'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import { computed, type Ref, shallowRef, watch } from 'vue'
import type { SettingsPageId } from './useSettingsNavigation.js'

const fieldsByPage = {
  main: DEFAULT_SETTINGS.filter((field) => field.group === 'main'),
  footprint: DEFAULT_SETTINGS.filter((field) => field.group === 'footprint'),
  performance: DEFAULT_SETTINGS.filter((field) => field.group === 'performance'),
  cache: DEFAULT_SETTINGS.filter((field) => field.group === 'datasource'),
}

/** 仅这些页持有需要确认的图表字段。 */
function isChartEditor(page: SettingsPageId | null): page is keyof typeof fieldsByPage {
  return page !== null && Object.hasOwn(fieldsByPage, page)
}

/** 当前设置来自控制器，未提交的字段只在当前设置会话存活。 */
export function useChartSettingsPages(
  controller: Readonly<Ref<ChartController | null>>,
  page: () => SettingsPageId | null,
  initialSettings: () => ChartSettings | undefined,
) {
  const live = useControllerSignal(
    controller,
    (chart) => chart.settings,
    () => normalizeSettings(initialSettings()),
  )
  const theme = useControllerSignal<'light' | 'dark'>(
    controller,
    (chart) => chart.theme,
    () => 'dark',
  )
  const cache = useControllerSignal(
    controller,
    (chart) => chart.marketDataCacheStats,
    () => null,
  )
  const edits = shallowRef<ChartSettings>({})
  const settings = computed(() => ({ ...live.value, ...edits.value }))
  const hasEdits = computed(() => Object.keys(edits.value).length > 0)
  const cacheUsage = computed(() => {
    const stats = cache.value
    return stats
      ? `${formatMiB(stats.usedBytes)} / ${formatMiB(stats.maxBytes)}（${stats.entryCount} 项）`
      : ''
  })
  const editor = computed(() => {
    const id = page()
    return isChartEditor(id) ? fieldsByPage[id] : null
  })
  const fields = computed(() => {
    const context: ChartSettings =
      page() === 'footprint' ? { ...settings.value, klineShape: FOOTPRINT_SHAPE } : settings.value
    return editor.value?.filter((field) => isSettingVisible(field, context)) ?? []
  })

  watch(
    () => page() !== null,
    (open) => {
      if (!open) edits.value = {}
    },
    { flush: 'sync' },
  )
  watch(
    controller,
    () => {
      edits.value = {}
    },
    { flush: 'sync' },
  )

  /** 记录由字段控件提供的值，其他字段继续读取当前图表。 */
  function updateField(path: string, value: unknown): void {
    const next = { ...edits.value }
    writeSetting(next, path, value)
    edits.value = next
  }

  /** 将当前设置页的字段恢复为默认草稿。 */
  function resetFields(): void {
    const next = { ...edits.value }
    for (const field of editor.value ?? [])
      writeSetting(next, field.path, resolveSettingDefault(field.default))
    edits.value = next
  }

  /** 一次提交所有编辑过的字段，不覆盖即时保存的配色和未编辑的字段。 */
  function applyFields(): void {
    if (hasEdits.value) controller.value?.updateSettingsFacade(edits.value)
  }

  /** 配色立即应用，使用内核的局部设置事务。 */
  function applyColors(colors: NonNullable<ChartSettings['colorPresetSettings']>): void {
    controller.value?.updateSettingsFacade({ colorPresetSettings: colors })
  }

  return {
    settings,
    editor,
    fields,
    theme,
    cache,
    cacheUsage,
    hasEdits,
    updateField,
    resetFields,
    applyFields,
    applyColors,
  }
}

/** 保留一位小数显示缓存大小。 */
function formatMiB(bytes: number): string {
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}
