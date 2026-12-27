/** 主题设置页：明暗模式修改写入注入的外观所有者。 */
import {
  normalizeSettings,
  THEME_MODE_OPTIONS,
  type ThemeMode,
} from '@363045841yyt/klinechart-core/config'
import { mount } from '@vue/test-utils'
import ChartThemeSettings from '@vue-src/components/settings/impl/ChartThemeSettings.vue'
import { createThemeModeFixture } from '@vue-src/composables/theme/__tests__/themeModeFixture.js'
import { THEME_MODE } from '@vue-src/composables/theme/useThemeMode.js'
import { expect, it } from 'vitest'
import { THEME_MODE_ITEM } from '../impl/settingsCatalog.js'

/** 挂载主题设置页并注入可控的明暗模式所有者。 */
function mountThemeSettings(initialMode: ThemeMode) {
  const themeMode = createThemeModeFixture(initialMode)
  const wrapper = mount(ChartThemeSettings, {
    props: { settings: normalizeSettings(), theme: 'dark' },
    global: { provide: { [THEME_MODE]: themeMode } },
  })
  return { wrapper, themeMode }
}

it.each(THEME_MODE_OPTIONS)('显示注入所有者当前选中的 $label 模式', (option) => {
  const { wrapper } = mountThemeSettings(option.value)
  try {
    expect(wrapper.get('[role="radiogroup"]').attributes('aria-label')).toBe(THEME_MODE_ITEM.label)
    const input = wrapper.get<HTMLInputElement>(`input[value="${option.value}"]`)
    expect(input.element.checked).toBe(true)
    expect(input.attributes('aria-label')).toBe(option.label)
  } finally {
    wrapper.unmount()
  }
})

it.each(THEME_MODE_OPTIONS)('选择 $label 时写入外观所有者', async (option) => {
  const initialMode: ThemeMode = option.value === 'dark' ? 'light' : 'dark'
  const { wrapper, themeMode } = mountThemeSettings(initialMode)
  try {
    const input = wrapper.get<HTMLInputElement>(`input[value="${option.value}"]`)
    await input.trigger('change')
    expect(themeMode.mode.value).toBe(option.value)
    expect(input.element.checked).toBe(true)
  } finally {
    wrapper.unmount()
  }
})
