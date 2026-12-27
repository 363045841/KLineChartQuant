/** 设置壳响应式导航测试：compact 下 Navigator 与详情页分屏，返回回到 Navigator。 */
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
import {
  SETTINGS_NAVIGATION,
  useSettingsNavigation,
} from '@vue-src/components/settings/navigation/impl/useSettingsNavigation.js'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h } from 'vue'

it('shows navigator and detail as separate full-screen panes on compact viewports', async () => {
  const originalWidth = window.innerWidth
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const navigation = useSettingsNavigation()
  navigation.openRoot()
  const wrapper = mount(
    defineComponent({
      setup: () => () => h(ApplicationSettings, { controller: null }),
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
    const dialog = document.querySelector<HTMLDialogElement>('dialog.settings-dialog')
    expect(dialog?.dataset.settingsLayout).toBe('compact')
    expect(dialog?.classList.contains('base-modal--fullscreen')).toBe(true)
    expect(dialog?.querySelector('.settings-detail')).toBeNull()
    const navigator = dialog?.querySelector('.settings-navigator')
    expect(navigator).not.toBeNull()

    const about = Array.from(
      dialog?.querySelectorAll<HTMLButtonElement>('.settings-navigator__link') ?? [],
    ).find((button) => button.textContent?.includes('关于'))
    expect(about).toBeDefined()
    about?.click()
    await flushPromises()

    expect(navigation.route.value.kind).toBe('detail')
    expect(dialog?.querySelector('.settings-detail')).not.toBeNull()
    expect(
      dialog
        ?.querySelector('.settings-navigator')
        ?.classList.contains('settings-dialog__pane--hidden'),
    ).toBe(true)

    const back = dialog?.querySelector<HTMLButtonElement>('[aria-label="返回"]')
    expect(back).not.toBeNull()
    back?.click()
    await flushPromises()

    expect(navigation.route.value).toEqual({ kind: 'navigator' })
    expect(dialog?.querySelector('.settings-detail')).toBeNull()
    expect(
      dialog
        ?.querySelector('.settings-navigator')
        ?.classList.contains('settings-dialog__pane--hidden'),
    ).toBe(false)
  } finally {
    wrapper.unmount()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
  }
})
