/** 工作区外观所有者：持久化偏好、响应同源窗口事件，并通过契约提供给子树。 */
import { scopedPersistenceName } from '@363045841yyt/klinechart-core/persistence-scope'
import { mount } from '@vue/test-utils'
import { useThemeMode, type ThemeModeContext } from '@vue-src/composables/theme/useThemeMode.js'
import { expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { provideWorkspaceAppearance } from '../impl/provideWorkspaceAppearance.js'

const APPEARANCE_KEY = scopedPersistenceName('@363045841yyt/klinechart/appearance')

/** 挂载最小宿主，让子组件通过真实契约读取外观状态。 */
function mountAppearanceHost() {
  let latest: ThemeModeContext | undefined
  const Probe = defineComponent({
    setup() {
      latest = useThemeMode()
      return () => h('output', latest?.mode.value ?? '')
    },
  })
  const Host = defineComponent({
    setup() {
      provideWorkspaceAppearance()
      return () => h(Probe)
    },
  })
  const wrapper = mount(Host)
  const context = latest
  if (!context) throw new Error('Theme mode probe did not initialize')
  return { wrapper, context }
}

it('默认使用暗色并在设置时持久化且同步子树', async () => {
  const { wrapper, context } = mountAppearanceHost()
  try {
    expect(wrapper.get('output').text()).toBe('dark')
    context.setMode('light')
    await nextTick()
    expect(wrapper.get('output').text()).toBe('light')
    expect(window.localStorage.getItem(APPEARANCE_KEY)).toBe('light')
  } finally {
    wrapper.unmount()
  }
})

it('读取已保存偏好并响应同源窗口变更，非法存储值回到默认模式', async () => {
  window.localStorage.setItem(APPEARANCE_KEY, 'auto')
  const { wrapper } = mountAppearanceHost()
  try {
    expect(wrapper.get('output').text()).toBe('auto')
    window.dispatchEvent(new StorageEvent('storage', { key: APPEARANCE_KEY, newValue: 'dark' }))
    await nextTick()
    expect(wrapper.get('output').text()).toBe('dark')
    window.dispatchEvent(
      new StorageEvent('storage', { key: APPEARANCE_KEY, newValue: 'invalid' }),
    )
    await nextTick()
    expect(wrapper.get('output').text()).toBe('dark')
  } finally {
    wrapper.unmount()
  }
})
