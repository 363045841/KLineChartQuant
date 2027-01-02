/** 验证工作区标签栏的标签操作、关闭入口与外部拖入载荷边界。 */
import { createThemeModeFixture } from '@vue-src/composables/theme/__tests__/themeModeFixture.js'
import { THEME_MODE } from '@vue-src/composables/theme/useThemeMode.js'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import TabBar from '../WorkspaceTabBar.vue'

/** 为标题栏测试提供明暗模式上下文。 */
function themeProvide() {
  return { provide: { [THEME_MODE]: createThemeModeFixture() } }
}

beforeEach(() =>
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  ),
)
afterEach(() => vi.unstubAllGlobals())

/** Web 特意传入桌面能力参数，确认能力开关仍以宿主模式为准。 */
function mountWebBar() {
  return mount(TabBar, {
    props: {
      workspaceId: 'web',
      tabs: [
        { id: 'a', spec: null },
        { id: 'b', spec: null },
      ],
      activeTabId: 'a',
      accent: 'currentColor',
      platform: 'win32',
      canDetach: true,
    },
    global: themeProvide(),
  })
}

it('Web 展示页面标签操作，不展示窗口按钮', async () => {
  const wrapper = mountWebBar()
  try {
    expect(wrapper.find('.tab-bar__controls').exists()).toBe(false)
    expect(wrapper.find('.tab-bar__title').exists()).toBe(false)
    expect(wrapper.text()).not.toContain('[object HTMLSpanElement]')
    await wrapper.get('[aria-label="新建标签页"]').trigger('click')
    await wrapper.get('[data-tab-id="b"]').trigger('click')
    await wrapper.get('[data-tab-id="b"]').trigger('auxclick', { button: 1 })
    expect(wrapper.emitted('create')).toEqual([[]])
    expect(wrapper.emitted('activate')).toEqual([['b']])
    expect(wrapper.emitted('close')).toEqual([['b']])
  } finally {
    wrapper.unmount()
  }
})

it('桌面标题显示传入的文字，而不是模板 DOM 引用', () => {
  const wrapper = mount(TabBar, {
    props: {
      desktop: true,
      title: 'KCQ Desktop',
      workspaceId: 'desktop',
      tabs: [{ id: 'a', spec: null }],
      activeTabId: 'a',
      accent: 'currentColor',
    },
    global: themeProvide(),
  })
  try {
    expect(wrapper.get('.tab-bar__title').text()).toBe('KCQ Desktop')
  } finally {
    wrapper.unmount()
  }
})

it('支持通过 #application-menu 插槽由宿主替换左上角菜单入口', () => {
  const wrapper = mount(TabBar, {
    props: {
      workspaceId: 'web',
      tabs: [{ id: 'a', spec: null }],
      activeTabId: 'a',
      accent: 'currentColor',
    },
    global: themeProvide(),
    slots: {
      'application-menu': '<button type="button" class="host-account">账户</button>',
    },
  })
  try {
    expect(wrapper.find('.tab-bar__application-menu .host-account').exists()).toBe(true)
    expect(wrapper.find('[aria-label="应用菜单"]').exists()).toBe(false)
  } finally {
    wrapper.unmount()
  }
})

it('Web 支持本地排序，拖出标签栏也不请求新窗口', async () => {
  const wrapper = mountWebBar()
  let payload = ''
  const dataTransfer = {
    types: ['text/plain'],
    effectAllowed: 'none',
    dropEffect: 'none',
    setData: (_type: string, value: string) => {
      payload = value
    },
    getData: () => payload,
  }
  try {
    const tab = wrapper.get('[data-tab-id="b"]')
    await tab.trigger('dragstart', { dataTransfer })
    await wrapper.get('.tab-bar__list').trigger('dragover', { dataTransfer, clientX: -1 })
    await wrapper.get('header').trigger('drop', { dataTransfer })
    await tab.trigger('dragend', { dataTransfer, clientX: 9999, clientY: 9999 })
    expect(wrapper.emitted('reorder')).toEqual([['b', 'a', 'before']])
    await tab.trigger('dragstart', { dataTransfer })
    window.dispatchEvent(new Event('drop', { cancelable: true }))
    await tab.trigger('dragend', { dataTransfer, clientX: 9999, clientY: 9999 })
    expect(wrapper.emitted('detach')).toBeUndefined()
    expect(wrapper.emitted('adopt')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

it('Web 忽略其他页面拖入的标签，即使它们使用相同工作区身份', async () => {
  const wrapper = mountWebBar()
  try {
    for (const fromWorkspaceId of ['other-page', 'web']) {
      await wrapper.get('header').trigger('drop', {
        dataTransfer: { getData: () => JSON.stringify({ fromWorkspaceId, tabId: 'b' }) },
      })
    }
    expect(wrapper.emitted('adopt')).toBeUndefined()
    expect(wrapper.emitted('reorder')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

it.each([
  ['not json', false],
  ['null', false],
  ['42', false],
  ['[]', false],
  ['{}', false],
  ['{"fromWorkspaceId":true,"tabId":"t"}', false],
  ['{"fromWorkspaceId":"w","tabId":1}', false],
  ['{"fromWorkspaceId":" ","tabId":"t"}', false],
  ['{"fromWorkspaceId":"w","tabId":""}', false],
  ['{"fromWorkspaceId":"source","tabId":"moved"}', true],
] as const)('拖入文本 %s 时只有合法身份触发接管', async (raw, valid) => {
  const wrapper = mount(TabBar, {
    props: {
      desktop: true,
      platform: 'win32',
      workspaceId: 'target',
      tabs: [{ id: 'target-tab', spec: null }],
      activeTabId: 'target-tab',
      accent: 'currentColor',
      canDetach: false,
      maximized: false,
    },
    global: themeProvide(),
  })
  try {
    await wrapper.find('header').trigger('drop', { dataTransfer: { getData: () => raw } })
    const expected = valid
      ? [[{ fromWorkspaceId: 'source', tabId: 'moved', target: null }]]
      : undefined
    expect(wrapper.emitted('adopt')).toEqual(expected)
    expect(wrapper.emitted('reorder')).toBeUndefined()
    expect(wrapper.emitted('detach')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

it.each([
  [1, 0],
  [3, 3],
] as const)('%i 个标签时渲染 %i 个关闭按钮', (tabCount, closeCount) => {
  const wrapper = mount(TabBar, {
    props: {
      workspaceId: 'web',
      tabs: Array.from({ length: tabCount }, (_, index) => ({
        id: `tab-${index}`,
        title: `T${index}`,
        spec: null,
      })),
      activeTabId: 'tab-0',
      accent: 'currentColor',
      platform: 'win32',
    },
    global: themeProvide(),
  })
  try {
    expect(wrapper.findAll('.tab-bar__close')).toHaveLength(closeCount)
  } finally {
    wrapper.unmount()
  }
})

it('每个标签都通过原生关闭按钮关闭，点击与按键都不激活标签', async () => {
  const wrapper = mount(TabBar, {
    props: {
      workspaceId: 'web',
      tabs: [
        { id: 'a', title: 'A', spec: null },
        { id: 'b', title: 'B', spec: null },
        { id: 'c', title: 'C', spec: null },
      ],
      activeTabId: 'a',
      accent: 'currentColor',
      platform: 'win32',
    },
    global: themeProvide(),
  })
  try {
    const closes = wrapper.findAll('.tab-bar__close')
    expect(closes).toHaveLength(3)
    for (const close of closes) {
      expect(close.element.tagName).toBe('BUTTON')
      expect(close.attributes('type')).toBe('button')
    }
    const inactive = wrapper.get('[data-tab-id="b"] .tab-bar__close')
    expect(inactive.attributes('aria-label')).toBe('关闭 B')
    // 原生按钮的 Enter/Space 会自行触发 click；按键事件不得冒泡激活父标签。
    await wrapper.get('[data-tab-id="c"] .tab-bar__close').trigger('keydown.enter')
    await wrapper.get('[data-tab-id="a"] .tab-bar__close').trigger('keydown.space')
    expect(wrapper.emitted('activate')).toBeUndefined()
    await inactive.trigger('click')
    await wrapper.get('[data-tab-id="c"] .tab-bar__close').trigger('click')
    await wrapper.get('[data-tab-id="a"] .tab-bar__close').trigger('click')
    expect(wrapper.emitted('close')).toEqual([['b'], ['c'], ['a']])
    expect(wrapper.emitted('activate')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})
