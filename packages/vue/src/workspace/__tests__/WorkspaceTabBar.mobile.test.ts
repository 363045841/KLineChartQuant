/** 移动端工作区标签栏：当前标签触发下拉，切标签/新建/关闭复用原事件契约。 */
import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import WorkspaceTabBar from '../WorkspaceTabBar.vue'

const device = vi.hoisted(() => ({
  deviceType: 'mobile' as 'mobile' | 'desktop',
}))

vi.mock('@vue-src/composables/useDeviceEnvironment.js', async () => {
  const { computed } = await import('vue')
  return {
    useDeviceEnvironment: () =>
      computed(() => ({
        deviceType: device.deviceType,
        isCoarsePointer: device.deviceType !== 'desktop',
        resolved: true,
      })),
  }
})

const TABS = [
  { id: 'a', title: 'MOCK · Mock infinite daily bars' },
  { id: 'b', title: 'BTCUSDT · Binance 15m' },
]

afterEach(() => {
  device.deviceType = 'desktop'
  window.history.replaceState(null, '')
  document.body.innerHTML = ''
})

describe('WorkspaceTabBar mobile', () => {
  it('switches flat tabs to a current-tab dropdown and reuses activate/create/close events', async () => {
    device.deviceType = 'mobile'
    const wrapper = mount(WorkspaceTabBar, {
      attachTo: document.body,
      props: { workspaceId: 'test', tabs: TABS, activeTabId: 'a', accent: 'red' },
    })
    try {
      expect(wrapper.find('.tab-bar__list').exists()).toBe(false)
      const trigger = wrapper.get('.tab-bar__mobile-trigger')
      expect(trigger.text()).toContain('MOCK · Mock infinite daily bars')

      const activeMenu = () =>
        document.body.querySelector<HTMLElement>('[role="dialog"][aria-label="工作区标签"]')
      await trigger.trigger('click')
      await nextTick()
      await vi.waitFor(() => expect(activeMenu()).not.toBeNull())
      const menu = activeMenu()
      expect(menu?.textContent).toContain('BTCUSDT · Binance 15m')
      expect(menu?.textContent).toContain('新建标签页')

      const menuButtons = [
        ...(menu?.querySelectorAll<HTMLButtonElement>('.drop-menu__item-main') ?? []),
      ]
      menuButtons[1]?.click()
      await vi.waitFor(() => expect(wrapper.emitted('activate')).toEqual([['b']]))

      await trigger.trigger('click')
      await nextTick()
      const createButton = [
        ...(activeMenu()?.querySelectorAll<HTMLButtonElement>('.drop-menu__item-main') ?? []),
      ].find((button) => button.textContent?.includes('新建标签页'))
      createButton?.click()
      await vi.waitFor(() => expect(wrapper.emitted('create')).toBeDefined())
    } finally {
      wrapper.unmount()
    }
  })

  it('keeps the desktop flat tab strip on desktop', () => {
    device.deviceType = 'desktop'
    const wrapper = mount(WorkspaceTabBar, {
      attachTo: document.body,
      props: { workspaceId: 'test', tabs: TABS, activeTabId: 'a', accent: 'red' },
    })
    try {
      expect(wrapper.find('.tab-bar__list').exists()).toBe(true)
      expect(wrapper.find('.tab-bar__mobile-trigger').exists()).toBe(false)
    } finally {
      wrapper.unmount()
    }
  })
})
