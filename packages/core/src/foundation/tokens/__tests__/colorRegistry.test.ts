/** 颜色 Token 注册表：路径读取、不可变覆盖、涨跌交换与脚本别名映射。 */
import { SCRIPT_COLOR_ALIASES } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import {
  applyColorOverrides,
  COLOR_SWAP_PAIRS,
  getColorToken,
  scriptColorTokenPath,
  swapColorPairs,
} from '../colorRegistry.js'
import { darkTheme } from '../theme-dark.js'
import { lightTheme } from '../theme-light.js'
import { resolveThemeColors } from '../theme-china.js'

describe('getColorToken', () => {
  it.each([
    ['background', lightTheme.colors.background],
    ['candleUpBody', lightTheme.colors.candleUpBody],
    ['ui.text', lightTheme.colors.ui.text],
    ['palette.i2', lightTheme.colors.palette.i2],
    ['scriptPalette.red', lightTheme.colors.scriptPalette.red],
    ['volumeProfile.pointOfControl', lightTheme.colors.volumeProfile.pointOfControl],
  ] as const)('%s 返回对应色值', (path, expected) => {
    expect(getColorToken(lightTheme.colors, path)).toBe(expected)
  })

  it.each(['', 'ui', 'missing', 'ui.missing', 'ui.text.extra', '__proto__.anything'])(
    '%s 路径非法或不是颜色时抛出 TypeError',
    (path) => {
      expect(() => getColorToken(lightTheme.colors, path)).toThrow(TypeError)
    },
  )
})

describe('applyColorOverrides', () => {
  it('按嵌套路径生成新快照，不污染原主题', () => {
    const colors = applyColorOverrides(lightTheme.colors, {
      candleUpBody: '#112233',
      'ui.text': '#445566',
      'volumeProfile.valueAreaUp': '#778899',
    })
    expect(colors).not.toBe(lightTheme.colors)
    expect(colors.candleUpBody).toBe('#112233')
    expect(colors.ui.text).toBe('#445566')
    expect(colors.volumeProfile.valueAreaUp).toBe('#778899')
    expect(colors.ui.background).toBe(lightTheme.colors.ui.background)
    expect(lightTheme.colors.ui.text).not.toBe('#445566')
  })

  it('空覆盖返回原对象引用', () => {
    expect(applyColorOverrides(lightTheme.colors, {})).toBe(lightTheme.colors)
  })
})

describe('swapColorPairs', () => {
  it.each([['light', lightTheme], ['dark', darkTheme]] as const)(
    '%s 主题只交换注册表声明的涨跌对',
    (_name, theme) => {
      const swapped = swapColorPairs(theme.colors)
      for (const [first, second] of COLOR_SWAP_PAIRS) {
        expect(getColorToken(swapped, first)).toBe(getColorToken(theme.colors, second))
        expect(getColorToken(swapped, second)).toBe(getColorToken(theme.colors, first))
      }
      expect(swapped.scriptPalette).toEqual(theme.colors.scriptPalette)
      expect(swapped.chartBackground).toBe(theme.colors.chartBackground)
    },
  )

  it('与 resolveThemeColors 的亚洲市场结果一致', () => {
    expect(resolveThemeColors('light', true)).toEqual(swapColorPairs(lightTheme.colors))
  })
})

describe('scriptColorTokenPath', () => {
  it.each(SCRIPT_COLOR_ALIASES)('%s 映射到存在且可读取的唯一颜色路径', (alias) => {
    const path = scriptColorTokenPath(alias)
    expect(getColorToken(lightTheme.colors, path)).toBe(
      alias === 'foreground' ? lightTheme.colors.foreground : lightTheme.colors.scriptPalette[alias],
    )
  })
})
