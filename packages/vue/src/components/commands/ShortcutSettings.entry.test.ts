/** 快捷键入口打开设置后，导航控制器与命令面板共享同一套打开/关闭语义。 */

import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
import {
  SETTINGS_NAVIGATION,
  useSettingsNavigation,
} from '@vue-src/components/settings/navigation/impl/useSettingsNavigation.js'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import CommandPalette from './CommandPalette.vue'

it('opens chart settings from the command palette', async () => {
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const navigation = useSettingsNavigation()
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
            navigation.openDetail({ page: 'shortcuts' })
          },
        }),
      ],
    }),
    {
      attachTo: document.body,
      global: {
        provide: {
          [MARKET_DATA_CONTEXT_KEY]: market,
          [SETTINGS_NAVIGATION]: navigation,
        },
      },
    },
  )
  try {
    await flushPromises()
    document.querySelector<HTMLButtonElement>('[aria-label="快捷键设置"]')!.click()
    await flushPromises()
    expect(navigation.route.value).toEqual({ kind: 'detail', target: { page: 'shortcuts' } })
    expect(paletteOpen.value).toBe(false)
    const settingsDialog = document.querySelector<HTMLDialogElement>('dialog.settings-dialog')
    expect(settingsDialog?.open).toBe(true)
    expect(settingsDialog?.querySelector('.shortcut-settings')).not.toBeNull()

    navigation.openDetail({ page: 'footprint' })
    await flushPromises()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
    expect(document.querySelector('dialog.settings-dialog[open]')).toBe(settingsDialog)
    expect(settingsDialog?.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
      '足迹图',
    )
    expect(settingsDialog?.querySelector('input[aria-label="搜索设置"]')).not.toBeNull()

    settingsDialog!.querySelector<HTMLButtonElement>('[aria-label="关闭"]')!.click()
    await flushPromises()
    expect(navigation.route.value).toEqual({ kind: 'closed' })
    paletteOpen.value = true
    await flushPromises()
    document.querySelector<HTMLButtonElement>('[aria-label="快捷键设置"]')!.click()
    await flushPromises()
    expect(document.querySelector<HTMLDialogElement>('dialog.settings-dialog')?.open).toBe(true)
  } finally {
    wrapper.unmount()
  }
})
