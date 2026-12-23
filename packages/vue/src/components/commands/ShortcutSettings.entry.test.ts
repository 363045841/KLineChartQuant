/** 命令面板关闭后，快捷键入口定位到统一设置窗口。 */
import { flushPromises, mount } from '@vue/test-utils'
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
import { useSettingsNavigation } from '@vue-src/components/settings/impl/useSettingsNavigation.js'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h, ref } from 'vue'
import CommandPalette from './CommandPalette.vue'

it('opens chart settings from the command palette', async () => {
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const { page, openSettings } = useSettingsNavigation()
  const paletteOpen = ref(true)
  const wrapper = mount(
    defineComponent({
      setup: () => () => [
        h(ApplicationSettings, {
          controller: null,
          page: page.value,
          onNavigate: openSettings,
        }),
        h(CommandPalette, {
          open: paletteOpen.value,
          'onUpdate:open': (value: boolean) => {
            paletteOpen.value = value
          },
          onOpenShortcuts: () => {
            openSettings('shortcuts')
          },
        }),
      ],
    }),
    {
      attachTo: document.body,
      global: { provide: { [MARKET_DATA_CONTEXT_KEY]: market } },
    },
  )
  try {
    await flushPromises()
    document.querySelector<HTMLButtonElement>('[aria-label="快捷键设置"]')!.click()
    await flushPromises()
    expect(page.value).toBe('shortcuts')
    expect(paletteOpen.value).toBe(false)
    const settingsDialog = document.querySelector<HTMLDialogElement>('dialog.settings-dialog')
    expect(settingsDialog?.open).toBe(true)
    expect(settingsDialog?.querySelector('.shortcut-settings')).not.toBeNull()

    openSettings('footprint')
    await flushPromises()
    expect(document.querySelectorAll('dialog[open]')).toHaveLength(1)
    expect(document.querySelector('dialog.settings-dialog[open]')).toBe(settingsDialog)
    expect(settingsDialog?.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('足迹图')
    expect(settingsDialog?.querySelector('input[aria-label="目标行数"]')).not.toBeNull()

    settingsDialog!.querySelector<HTMLButtonElement>('[aria-label="关闭"]')!.click()
    await flushPromises()
    paletteOpen.value = true
    await flushPromises()
    document.querySelector<HTMLButtonElement>('[aria-label="快捷键设置"]')!.click()
    await flushPromises()
    expect(document.querySelector<HTMLDialogElement>('dialog.settings-dialog')?.open).toBe(true)
  } finally {
    wrapper.unmount()
  }
})
