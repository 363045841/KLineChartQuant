// 验证主题覆盖的兼容性、嵌套合并和实例隔离。
import { describe, expect, it } from 'vitest'
import {
  COLOR_PRESET_GROUPS,
  COLOR_PRESET_ITEMS,
  normalizeColorPresetSettings,
} from '../colorPresetSettings.js'
import { resolveThemeColors } from '../theme-china.js'
import { darkTheme } from '../theme-dark.js'
import { lightTheme } from '../theme-light.js'
import { themeToCssVars } from '../themeToCssVars.js'

describe('语义主题覆盖', () => {
  it('只保留预设白名单内的覆盖项，并过滤未知字段与空值', () => {
    expect(
      normalizeColorPresetSettings({
        light: {
          candleUpBody: '#123456',
          volumeNeutral: '#abcdef',
          'ui.text': '#abcdef',
          gridMinor: '#000000',
          alertActive: '#111111',
          axisText: 12,
          unknown: '#fff',
          ui: { text: '#654321' },
        },
        dark: { 'ui.input': ' ' },
        other: { chartBackground: '#fff' },
      }),
    ).toEqual({
      light: {
        candleUpBody: '#123456',
        volumeNeutral: '#abcdef',
        'ui.text': '#abcdef',
      },
    })
  })

  it('颜色预设条目只引用已声明分组，且每个分组都有条目', () => {
    const groupIds = COLOR_PRESET_GROUPS.map((group) => group.id)
    expect(new Set(groupIds).size).toBe(groupIds.length)
    expect(COLOR_PRESET_ITEMS.every((item) => groupIds.includes(item.group))).toBe(true)
    expect(COLOR_PRESET_GROUPS.every((group) => COLOR_PRESET_ITEMS.some((item) => item.group === group.id))).toBe(true)
  })

  it.each([
    ['rgb(0, 0, 0)', '#000000'],
    ['hsl(0, 100%, 50%)', '#ff0000'],
  ])('颜色覆盖在边界规范化为 %s → %s', (input, expected) => {
    expect(normalizeColorPresetSettings({ light: { background: input } })).toEqual({
      light: { background: expected },
    })
  })

  it('颜色预设拒绝主题引用和非颜色值', () => {
    expect(() =>
      normalizeColorPresetSettings({ light: { background: '@token:ui.muted' } }),
    ).toThrow(TypeError)
    expect(() => normalizeColorPresetSettings({ light: { background: 'not-a-color' } })).toThrow(
      TypeError,
    )
  })

  it.each([null, [], 'invalid', { light: [] }, { dark: { 'ui.text': 12 } }])(
    '拒绝非法配置 %j',
    (value) => {
      expect(normalizeColorPresetSettings(value)).toEqual({})
    },
  )

  it('同一份设置生成渲染器颜色和 CSS，同时保留未覆盖的 UI Token', () => {
    const settings = { light: { chartBackground: '#123456', 'ui.text': '#abcdef' } }
    const colors = resolveThemeColors('light', false, settings)
    const css = themeToCssVars({ ...lightTheme, colors })
    expect(colors.chartBackground).toBe(css['--klc-color-chart-background'])
    expect(css['--klc-color-ui-text']).toBe('#abcdef')
    expect(colors.ui.border).toBe(lightTheme.colors.ui.border)
    expect(lightTheme.colors.ui.text).not.toBe('#abcdef')
    expect(resolveThemeColors('light', false).ui).toEqual(lightTheme.colors.ui)
  })

  it('深浅覆盖和重置不跨主题，亚洲涨跌规则仍然先于显式覆盖', () => {
    const settings = { light: { candleUpBody: '#123456' }, dark: { 'ui.text': '#abcdef' } }
    expect(resolveThemeColors('light', true, settings).candleUpBody).toBe('#123456')
    expect(resolveThemeColors('dark', false, settings).candleUpBody).toBe(
      darkTheme.colors.candleUpBody,
    )
    const reset = normalizeColorPresetSettings({ ...settings, light: {} })
    expect(resolveThemeColors('light', false, reset)).toBe(lightTheme.colors)
    expect(resolveThemeColors('dark', false, reset).ui.text).toBe('#abcdef')
  })
})
