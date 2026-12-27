/** 验证标签切换保留工作台实例，只有关闭标签才卸载对应工作台。 */
import { createThemeModeFixture } from '@vue-src/composables/theme/__tests__/themeModeFixture.js'
import { THEME_MODE } from '@vue-src/composables/theme/useThemeMode.js'
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import WorkspaceContent from '../WorkspaceContent.vue'

/** 为工作区内容测试提供明暗模式上下文。 */
function themeProvide() {
  return { provide: { [THEME_MODE]: createThemeModeFixture() } }
}

const lifecycle = vi.hoisted(() => ({ mounted: 0, unmounted: 0 }))
vi.mock('../../workbench/KlineWorkbench.vue', async () => {
  const { defineComponent, h, onUnmounted } = await import('vue')
  return {
    default: defineComponent({
      name: 'KlineWorkbench',
      setup(_, { slots }) {
        const id = ++lifecycle.mounted
        onUnmounted(() => {
          lifecycle.unmounted++
        })
        return () =>
          h('div', { 'data-instance': id }, [
            slots['toolbar-start']?.(),
            slots['source-management']?.(),
            slots['chart-overlay']?.(),
          ])
      },
    }),
  }
})

it('切换与排序不重建图表，关闭时只销毁对应实例', async () => {
  const a = { id: 'a', spec: null }
  const b = { id: 'b', spec: null }
  const wrapper = mount(WorkspaceContent, {
    props: { tabs: [a, b], activeTabId: 'a' },
    global: themeProvide(),
  })
  try {
    expect(lifecycle.mounted).toBe(2)
    expect(wrapper.get('[data-instance="1"]').attributes('layout-storage-id')).toBe('a')
    expect(wrapper.get('[data-instance="2"]').attributes('layout-storage-id')).toBe('b')
    expect(wrapper.get('[data-instance="1"]').attributes('restore-layout')).toBe('true')
    expect(wrapper.get<HTMLElement>('[data-instance="1"]').element.style.display).not.toBe('none')
    expect(wrapper.get<HTMLElement>('[data-instance="2"]').element.style.display).toBe('none')
    await wrapper.setProps({ activeTabId: 'b', tabs: [b, a] })
    expect(lifecycle.mounted).toBe(2)
    expect(lifecycle.unmounted).toBe(0)
    expect(wrapper.get<HTMLElement>('[data-instance="2"]').element.style.display).not.toBe('none')
    await wrapper.setProps({ tabs: [b] })
    expect(lifecycle.unmounted).toBe(1)
    expect(wrapper.get<HTMLElement>('[data-instance="2"]').element.style.display).not.toBe('none')
  } finally {
    wrapper.unmount()
  }
  expect(lifecycle.unmounted).toBe(2)
})

it('向每个标签页的 KlineWorkbench 透传宿主插槽并携带 tab 与 active 上下文', () => {
  const a = { id: 'a', spec: null }
  const b = { id: 'b', spec: null }
  const wrapper = mount(WorkspaceContent, {
    props: { tabs: [a, b], activeTabId: 'b' },
    global: themeProvide(),
    slots: {
      'source-management': ({ tab }: { tab: { id: string } }) => `source:${tab.id}`,
      'chart-overlay': ({ tab, active }: { tab: { id: string }; active: boolean }) =>
        `overlay:${tab.id}:${active ? 'active' : 'idle'}`,
    },
  })
  try {
    const instances = wrapper.findAll('[data-instance]')
    expect(instances[0]?.text()).toContain('source:a')
    expect(instances[0]?.text()).toContain('overlay:a:idle')
    expect(instances[1]?.text()).toContain('source:b')
    expect(instances[1]?.text()).toContain('overlay:b:active')
  } finally {
    wrapper.unmount()
  }
})
