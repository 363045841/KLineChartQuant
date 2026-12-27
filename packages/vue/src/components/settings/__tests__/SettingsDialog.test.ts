/** 设置弹窗在 compact 布局下的层级切换由统一导航栈驱动。 */
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import ApplicationSettings from '@vue-src/components/settings/impl/ApplicationSettings.vue'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { expect, it, onTestFinished } from 'vitest'
import { defineComponent, h } from 'vue'

it('shows navigator and detail as separate full-screen panes on compact viewports', async () => {
  const originalWidth = window.innerWidth
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  runtime.service.push({ kind: 'settings' })
  const wrapper = mount(
    defineComponent({
      setup: () => () => h(ApplicationSettings, { controller: null }),
    }),
    {
      attachTo: document.body,
      global: {
        provide: {
          [MARKET_DATA_CONTEXT_KEY]: market,
          [NAVIGATION_SERVICE]: runtime.service,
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

    expect(runtime.service.layers.value.at(-1)).toEqual({
      kind: 'settings',
      target: { page: 'about' },
    })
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

    expect(runtime.service.layers.value).toEqual([{ kind: 'settings' }])
    expect(dialog?.querySelector('.settings-detail')).toBeNull()
    expect(
      dialog
        ?.querySelector('.settings-navigator')
        ?.classList.contains('settings-dialog__pane--hidden'),
    ).toBe(false)
  } finally {
    wrapper.unmount()
    runtime.dispose()
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: originalWidth })
  }
})
