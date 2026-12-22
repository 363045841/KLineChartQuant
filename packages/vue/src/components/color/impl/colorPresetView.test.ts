/** 颜色预设面板纯逻辑：分组投影与设置快照更新。 */
import {
  COLOR_PRESET_GROUPS,
  COLOR_PRESET_ITEMS,
  getColorToken,
  resolveThemeColors,
} from '@363045841yyt/klinechart-core'
import { describe, expect, it } from 'vitest'
import {
  buildColorPresetGroups,
  resetColorPresetTheme,
  setColorPresetValue,
} from './colorPresetView.js'

const overrides = {
  dark: {
    candleUpBorder: '#123456',
    volumeNeutral: '#abcdef',
  },
}

describe('buildColorPresetGroups', () => {
  it('按 core 分组顺序映射全部条目和当前主题色值', () => {
    const colors = resolveThemeColors('dark', false, overrides)
    const groups = buildColorPresetGroups(colors)

    expect(groups.map(({ id, label }) => ({ id, label }))).toEqual(
      COLOR_PRESET_GROUPS.map(({ id, label }) => ({ id, label })),
    )
    expect(groups.flatMap((group) => group.items.map((item) => item.key))).toEqual(
      COLOR_PRESET_ITEMS.map((item) => item.key),
    )
    for (const item of groups.flatMap((group) => group.items)) {
      expect(item.value).toBe(getColorToken(colors, item.key))
    }
  })

  it.each([
    ['candleUpBorder', '#123456'],
    ['volumeNeutral', '#abcdef'],
  ] as const)('%s 读取用户覆盖后的最终颜色', (key, expected) => {
    const items = buildColorPresetGroups(
      resolveThemeColors('dark', false, overrides),
    ).flatMap((group) => group.items)
    expect(items.find((item) => item.key === key)?.value).toBe(expected)
  })
})

describe('颜色预设快照更新', () => {
  const base = {
    preset: 'zen',
    light: { background: '#111111', 'ui.text': '#222222' },
    dark: { volumeUp: '#333333' },
  } as const

  it.each([
    {
      name: '覆盖当前主题单个颜色时保留预设、另一主题和嵌套 UI 覆盖',
      run: () => setColorPresetValue(base, 'dark', 'candleUpBorder', '#444444'),
      expected: {
        preset: 'zen',
        light: { background: '#111111', 'ui.text': '#222222' },
        dark: { volumeUp: '#333333', candleUpBorder: '#444444' },
      },
    },
    {
      name: '空设置写入单个颜色只生成当前主题覆盖',
      run: () => setColorPresetValue(undefined, 'light', 'background', '#010203'),
      expected: { light: { background: '#010203' } },
    },
    {
      name: '重置一个主题时保留预设和另一主题',
      run: () => resetColorPresetTheme(base, 'dark'),
      expected: {
        preset: 'zen',
        light: { background: '#111111', 'ui.text': '#222222' },
      },
    },
    {
      name: '重置唯一主题后返回空设置',
      run: () => resetColorPresetTheme({ dark: { background: '#010203' } }, 'dark'),
      expected: {},
    },
  ])('$name', ({ run, expected }) => {
    expect(run()).toEqual(expected)
  })
})
