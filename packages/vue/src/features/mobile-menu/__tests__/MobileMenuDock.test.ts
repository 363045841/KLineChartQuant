/** 移动端底部菜单：无文字图标栏、BaseModal sheet 契约与统一导航层交互。 */
import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { defineComponent, h } from 'vue'
import MobileMenuDock from '../impl/MobileMenuDock.vue'
import MobileMenuSheet from '../impl/MobileMenuSheet.vue'
import type { MobileMenus } from '../types.js'

const icon = defineComponent({ render: () => h('svg', { 'data-test-icon': '' }) })

const MENUS: MobileMenus = {
  indicators: {
    label: '指标',
    groups: [
      {
        id: 'indicators',
        label: '指标',
        items: [{ id: 'indicator.select', label: '指标选择', icon }],
      },
    ],
  },
  drawings: {
    label: '绘图',
    groups: [
      {
        id: 'base',
        label: '基础',
        items: [{ id: 'drawing.tool:cursor', label: '光标', icon, selected: true }],
      },
      {
        id: 'drawing-actions',
        label: '图元',
        items: [{ id: 'drawing.clear-all', label: '删除所有图元', icon }],
      },
    ],
  },
  more: {
    label: '更多',
    groups: [
      {
        id: 'tools',
        label: '工具',
        items: [{ id: 'command.palette', label: '命令面板', icon }],
      },
    ],
  },
}

function mountHost() {
  const onSelect = vi.fn()
  const onSettings = vi.fn()
  const Host = defineComponent({
    setup() {
      useOrProvideNavigationService()
      return () =>
        h('div', [
          h(MobileMenuDock, { onSettings }),
          h(MobileMenuSheet, { menus: MENUS, onSelect }),
        ])
    },
  })
  return { wrapper: mount(Host, { attachTo: document.body }), onSelect, onSettings }
}

function sheetDialog(): HTMLDialogElement | null {
  return document.querySelector<HTMLDialogElement>('.base-modal--sheet')
}

afterEach(() => {
  document.body.innerHTML = ''
  window.history.replaceState(null, '')
})

describe('MobileMenuDock', () => {
  it('renders four icon-only buttons and opens the sheet through BaseModal list contract', async () => {
    const { wrapper } = mountHost()
    try {
      const buttons = wrapper.findAll('.mobile-menu__dock-button')
      expect(buttons).toHaveLength(4)
      expect(buttons.map((button) => button.attributes('aria-label'))).toEqual([
        '指标',
        '绘图',
        '更多',
        '设置',
      ])
      for (const button of buttons) expect(button.text().trim()).toBe('')

      await buttons[1]!.trigger('click')
      await vi.waitFor(() => expect(sheetDialog()?.open).toBe(true))
      const dialog = sheetDialog()
      expect(dialog?.getAttribute('aria-label')).toBe('绘图')
      expect(dialog?.querySelector('.base-body--list')).not.toBeNull()
      expect(
        dialog?.querySelector(
          '.modal-sheet__scroll.modal-scroll-area .overlay-scroll-area__viewport',
        ),
      ).not.toBeNull()
      expect(dialog?.textContent).toContain('基础')
      expect(dialog?.textContent).toContain('图元')
      expect(dialog?.textContent).toContain('删除所有图元')
      expect(buttons[1]!.attributes('aria-expanded')).toBe('true')
    } finally {
      wrapper.unmount()
    }
  })

  it('emits selected actions and closes through the modal owner', async () => {
    const { wrapper, onSelect, onSettings } = mountHost()
    try {
      const buttons = wrapper.findAll('.mobile-menu__dock-button')
      await buttons[1]!.trigger('click')
      await vi.waitFor(() => expect(sheetDialog()?.open).toBe(true))
      const dialog = sheetDialog()
      const item = dialog?.querySelector<HTMLButtonElement>('.navigator-item')
      item?.click()
      expect(onSelect).toHaveBeenCalledWith('drawings', 'drawing.tool:cursor')
      expect(item?.getAttribute('aria-pressed')).toBe('true')

      const cancel = new Event('cancel', { cancelable: true })
      dialog?.dispatchEvent(cancel)
      await vi.waitFor(() => expect(sheetDialog()).toBeNull())
      expect(buttons[1]!.attributes('aria-expanded')).toBe('false')

      await buttons[3]!.trigger('click')
      expect(onSettings).toHaveBeenCalledOnce()
      await nextTick()
    } finally {
      wrapper.unmount()
    }
  })
})
