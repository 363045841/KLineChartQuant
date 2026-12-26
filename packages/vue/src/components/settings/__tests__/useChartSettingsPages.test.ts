/** 图表设置页：字段修改与页级重置直接提交到控制器，不保留第二份草稿状态。 */
import {
  type ChartSettings,
  normalizeSettings,
  resolveSettingDefault,
} from '@363045841yyt/klinechart-core/config'
import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { getChartSettingsPageFields } from '@vue-src/components/settings/impl/chartSettingsManifest.js'
import { useChartSettingsPages } from '@vue-src/components/settings/impl/useChartSettingsPages.js'
import { describe, expect, it, vi } from 'vitest'
import { effectScope, shallowRef } from 'vue'

type SettingsController = Pick<
  ChartController,
  'settings' | 'theme' | 'marketDataCacheStats' | 'updateSettingsFacade'
>

/** 构造最小设置控制器：写入 patch 同步更新设置信号，模拟内核设置投影。 */
function createSettingsController(initial: ChartSettings) {
  const settings = createSignal<Readonly<ChartSettings>>(normalizeSettings(initial))
  const theme = createSignal<'light' | 'dark'>('dark')
  const cacheStats = createSignal<ReturnType<ChartController['marketDataCacheStats']['peek']>>({
    usedBytes: 0,
    maxBytes: 1024,
    entryCount: 0,
  })
  const updateSettingsFacade = vi.fn((patch: ChartSettings) => {
    settings.set({ ...settings.peek(), ...patch })
  })
  const controller: SettingsController = {
    settings,
    theme,
    marketDataCacheStats: cacheStats,
    updateSettingsFacade,
  }
  return { controller, updateSettingsFacade }
}

function setup(initial: ChartSettings) {
  const { controller, updateSettingsFacade } = createSettingsController(initial)
  const controllerRef = shallowRef<SettingsController | null>(controller)
  const scope = effectScope()
  const pages = scope.run(() =>
    useChartSettingsPages(
      controllerRef,
      () => 'main',
      () => undefined,
    ),
  )
  if (!pages) throw new Error('Chart settings scope did not run')
  return { pages, updateSettingsFacade, stop: () => scope.stop() }
}

describe('useChartSettingsPages', () => {
  it('commits a field update immediately and exposes the controller value', () => {
    const { pages, updateSettingsFacade, stop } = setup({ showGridLines: true })
    try {
      pages.updateField('showGridLines', false)
      expect(updateSettingsFacade).toHaveBeenCalledWith({ showGridLines: false })
      expect(pages.settings.value.showGridLines).toBe(false)
    } finally {
      stop()
    }
  })

  it('resets every field of the current page to its default in one patch', () => {
    const { pages, updateSettingsFacade, stop } = setup({ showGridLines: false })
    try {
      const expected = Object.fromEntries(
        getChartSettingsPageFields('main').map((field) => [
          field.path,
          resolveSettingDefault(field.default),
        ]),
      )
      pages.resetFields()
      expect(updateSettingsFacade).toHaveBeenCalledTimes(1)
      expect(updateSettingsFacade).toHaveBeenCalledWith(expected)
    } finally {
      stop()
    }
  })
})
