/** 快捷键入口从命令面板打开后，设置弹窗与导航层栈保持一致。 */
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import CommandPalette from './CommandPalette.vue'

it('opens chart settings from the command palette', async () => {
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  const navigation = runtime.service
  const paletteOpen = ref(true)
  const wrapper = mount(
    defineComponent({
      setup: () => () => [
        h(ApplicationSettings, { controller: null }),
        h(CommandPalette, {
          open: paletteOpen.value,
          'onUpdate:open': (value: boolean) => {
            paletteOpen.value = value
          },
          onOpenShortcuts: () => {
            paletteOpen.value = false
            navigation.push({ kind: 'settings' })
            navigation.push({ kind: 'settings', target: { page: 'shortcuts' } })
          },
        }),
      ],
    }),
    {
      attachTo: document.body,
      global: {
        provide: {
          [MARKET_DATA_CONTEXT_KEY]: market,
          [NAVIGATION_SERVICE]: navigation,
        },
      },
    },
  )
  try {
    await flushPromises()
    document.querySelector<HTMLButtonElement>('[aria-label="快捷键设置"]')!.click()
    await flushPromises()
    expect(navigation.layers.value.at(-1)).toEqual({
      kind: 'settings',
      target: { page: 'shortcuts' },
    })
    expect(paletteOpen.value).toBe(false)
    const settingsDialog = document.querySelector<HTMLDialogElement>('dialog.settings-dialog')
    expect(settingsDialog?.open).toBe(true)
    expect(settingsDialog?.querySelector('.shortcut-settings')).not.toBeNull()

    navigation.push({ kind: 'settings', target: { page: 'footprint' } })
    await flushPromises()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
    expect(document.querySelector('dialog.settings-dialog[open]')).toBe(settingsDialog)
    expect(settingsDialog?.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      '足迹图',
    )
    expect(settingsDialog?.querySelector('.navigator-detail')).not.toBeNull()

    settingsDialog!.querySelector<HTMLButtonElement>('[aria-label="关闭"]')!.click()
    await flushPromises()
    expect(navigation.layers.value).toEqual([])
  } finally {
    wrapper.unmount()
    runtime.dispose()
  }
})
