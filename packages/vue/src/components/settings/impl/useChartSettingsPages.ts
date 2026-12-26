// 图表与缓存设置直接读写控制器，页面只投影当前设置与页级重置命令。
import {
  type ChartSettings,
  normalizeSettings,
  resolveSettingDefault,
  writeSetting,
} from '@363045841yyt/klinechart-core/config'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
import { computed, type Ref } from 'vue'
import {
  getChartSettingsPageFields,
  isChartSettingsPage,
  resolveChartSettingsFieldGroups,
} from './chartSettingsManifest.js'
import type { SettingsPageId } from './settingsCatalog.js'

type ChartSettingsController = Pick<
  ChartController,
  'settings' | 'theme' | 'marketDataCacheStats' | 'updateSettingsFacade'
>

/**
 * 图表设置页状态：设置值、页字段与即时提交命令。
 *
 * @param controller 图表控制器，为空时只读展示初始设置
 * @param page 当前设置页
 * @param initialSettings 无控制器时的初始设置
 * @returns 设置视图与立即提交、重置命令
 */
export function useChartSettingsPages(
  controller: Readonly<Ref<ChartSettingsController | null>>,
  page: () => SettingsPageId | null,
  initialSettings: () => ChartSettings | undefined,
) {
  const settings = useControllerSignal<Readonly<ChartSettings>, ChartSettingsController>(
    controller,
    (chart) => chart.settings,
    () => normalizeSettings(initialSettings()),
  )
  const theme = useControllerSignal<'light' | 'dark', ChartSettingsController>(
    controller,
    (chart) => chart.theme,
    () => 'dark',
  )
  const cache = useControllerSignal<
    ReturnType<ChartController['marketDataCacheStats']['peek']> | null,
    ChartSettingsController
  >(
    controller,
    (chart) => chart.marketDataCacheStats,
    () => null,
  )
  const cacheUsage = computed(() => {
    const stats = cache.value
    return stats
      ? `${formatMiB(stats.usedBytes)} / ${formatMiB(stats.maxBytes)}（${stats.entryCount} 项）`
      : ''
  })
  const editor = computed(() => {
    const id = page()
    return isChartSettingsPage(id) ? getChartSettingsPageFields(id) : null
  })
  const groups = computed(() => {
    const id = page()
    if (!isChartSettingsPage(id)) return []
    return resolveChartSettingsFieldGroups(id, settings.value)
  })

  /** 将设置 patch 立即提交到控制器。 */
  function applySettings(patch: ChartSettings): void {
    controller.value?.updateSettingsFacade(patch)
  }

  /** 立即提交单个字段值，设置页不保留第二份状态。 */
  function updateField(path: string, value: unknown): void {
    const patch: ChartSettings = {}
    writeSetting(patch, path, value)
    applySettings(patch)
  }

  /** 立即把当前设置页的全部字段恢复为默认值。 */
  function resetFields(): void {
    const patch: ChartSettings = {}
    for (const field of editor.value ?? [])
      writeSetting(patch, field.path, resolveSettingDefault(field.default))
    if (Object.keys(patch).length > 0) applySettings(patch)
  }

  /** 配色快照立即应用，走同一份控制器设置写入。 */
  function applyColors(colors: NonNullable<ChartSettings['colorPresetSettings']>): void {
    applySettings({ colorPresetSettings: colors })
  }

  return {
    settings,
    editor,
    groups,
    theme,
    cache,
    cacheUsage,
    updateField,
    resetFields,
    applyColors,
  }
}

/** 保留一位小数显示缓存大小。 */
function formatMiB(bytes: number): string {
  return `${(bytes / 1024 ** 2).toFixed(1)} MiB`
}
