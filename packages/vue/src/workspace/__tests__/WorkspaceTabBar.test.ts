/** 从组件真实 drop 入口验证外部文本载荷，不仅测试解析器本身。 */
import { readFileSync } from 'node:fs'
import { URL as NodeURL } from 'node:url'
import { createThemeModeFixture } from '@vue-src/composables/theme/__tests__/themeModeFixture.js'
import { THEME_MODE } from '@vue-src/composables/theme/useThemeMode.js'
import { mount } from '@vue/test-utils'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import TabBar from '../WorkspaceTabBar.vue'

const SOURCE = readFileSync(new NodeURL('../WorkspaceTabBar.vue', import.meta.url), 'utf8')

/** 取出组件样式块里的规则；注释先剔除，避免把说明文字当成声明。 */
function styleRules(): ReadonlyArray<{ selector: string; body: string }> {
  const style = SOURCE.slice(SOURCE.indexOf('<style'), SOURCE.lastIndexOf('</style>'))
  const withoutComments = style.replace(/\/\*[\s\S]*?\*\//g, '')
  return [...withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector.trim(),
    body,
  }))
}

/** 关闭图标的样式契约：槽位恒定，状态只切换可见性。 */
const closeRules = () => styleRules().filter(({ selector }) => selector.includes('tab-bar__close'))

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

it('关闭按钮槽位恒定：任何状态都不再改动 width 与 margin', () => {
  const rules = closeRules()
  const base = rules.find(({ selector }) => selector === '.tab-bar__close')
  expect(base).toBeDefined()
  // 基础规则直接给出最终槽位，不再从零宽展开。
  expect(base?.body).toMatch(/width:\s*14px/)
  expect(base?.body).toMatch(/margin-left:\s*4px/)
  expect(base?.body).not.toMatch(/width:\s*0/)
  expect(base?.body).not.toMatch(/margin-left:\s*0/)
  // 状态规则只切换可见性，不得再声明尺寸或外边距。
  for (const { selector, body } of rules) {
    if (selector === '.tab-bar__close') continue
    expect(body, selector).not.toMatch(/(^|[;{\s])(width|margin|margin-left)\s*:/)
  }
})

it('关闭按钮不再过渡布局属性，只过渡透明度', () => {
  for (const { selector, body } of closeRules()) {
    for (const [, value] of body.matchAll(/transition\s*:\s*([^;]+)/g)) {
      expect(value, selector).not.toMatch(/width|margin/)
    }
  }
})

it('默认态隐藏关闭按钮，活动、悬停与聚焦态显示', () => {
  const rules = closeRules()
  const base = rules.find(({ selector }) => selector === '.tab-bar__close')
  expect(base?.body).toMatch(/visibility:\s*hidden/)
  // 只有标签自身状态驱动的规则才切换可见性；图标自身的 :hover / :focus-visible 只改颜色。
  const stateRules = rules.filter(({ selector }) => selector.startsWith('.tab-bar__tab'))
  expect(stateRules.length).toBeGreaterThan(0)
  for (const { selector, body } of stateRules) {
    expect(body, selector).toMatch(/visibility:\s*visible/)
    expect(body, selector).toMatch(/pointer-events:\s*auto/)
  }
})

it('非活动标签也渲染关闭按钮，鼠标与键盘都能关闭', async () => {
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
    // 三个标签都渲染关闭按钮：槽位与状态无关，不能靠是否渲染来收起。
    expect(wrapper.findAll('.tab-bar__close')).toHaveLength(3)
    const inactive = wrapper.get('[data-tab-id="b"] .tab-bar__close')
    expect(inactive.attributes('aria-label')).toBe('关闭 B')
    expect(inactive.attributes('role')).toBe('button')
    await inactive.trigger('click')
    await wrapper.get('[data-tab-id="c"] .tab-bar__close').trigger('keydown.enter')
    await wrapper.get('[data-tab-id="a"] .tab-bar__close').trigger('keydown.space')
    expect(wrapper.emitted('close')).toEqual([['b'], ['c'], ['a']])
    // 点关闭按钮不能顺带激活标签。
    expect(wrapper.emitted('activate')).toBeUndefined()
  } finally {
    wrapper.unmount()
  }
})

it('只剩一个标签时不渲染关闭按钮', () => {
  const wrapper = mount(TabBar, {
    props: {
      workspaceId: 'web',
      tabs: [{ id: 'a', title: 'A', spec: null }],
      activeTabId: 'a',
      accent: 'currentColor',
      platform: 'win32',
    },
    global: themeProvide(),
  })
  try {
    expect(wrapper.findAll('.tab-bar__close')).toHaveLength(0)
  } finally {
    wrapper.unmount()
  }
})
