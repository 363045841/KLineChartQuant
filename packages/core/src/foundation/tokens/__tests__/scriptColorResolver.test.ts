/**
 * 脚本颜色别名解析测试。
 *
 * 这一层是别名契约与 tokens 之间唯一的接线处，因此守住三件事：
 *   1. 每个别名都能解析成主题里的具体色值；
 *   2. alpha 后缀原样保留，CSS 字面量不参与解析；
 *   3. 未知别名直接报错，不退化成透明或默认色。
 */
import { SCRIPT_COLOR_ALIASES } from '@363045841yyt/klinechart-plot-contracts'
import { describe, expect, it } from 'vitest'
import { darkTheme, lightTheme, resolveThemeColors } from '../index.js'
import { createScriptColorResolver, scriptColorTokenCssVar } from '../scriptColorResolver.js'

const light = createScriptColorResolver(lightTheme.colors)
const dark = createScriptColorResolver(darkTheme.colors)

describe('createScriptColorResolver', () => {
  it('resolves namespaced tokens at paint time and rejects non-color paths', () => {
    expect(light('@token:volumeProfile.pointOfControl')).toBe(
      lightTheme.colors.volumeProfile.pointOfControl,
    )
    expect(dark('@token:volumeProfile.valueAreaUp')).toBe(
      darkTheme.colors.volumeProfile.valueAreaUp,
    )
    expect(() => light('@token:volumeProfile')).toThrow(TypeError)
    expect(() => light('@token:__proto__.anything')).toThrow(TypeError)
  })
  it.each(SCRIPT_COLOR_ALIASES)('把 %s 别名解析到主题色值', (alias) => {
    const expected =
      alias === 'foreground' ? lightTheme.colors.foreground : lightTheme.colors.scriptPalette[alias]
    expect(light(`@${alias}`)).toBe(expected)
  })

  it('前景别名跟随用户前景覆盖，不再维护独立脚本前景色', () => {
    const colors = resolveThemeColors('dark', false, { dark: { foreground: '#123456' } })
    expect(createScriptColorResolver(colors)('@foreground')).toBe('#123456')
  })

  it('把成交量 Token 解析到当前主题的成交量颜色', () => {
    expect(
      ['volumeUp', 'volumeDown', 'volumeNeutral'].map((token) => dark(`@token:${token}`)),
    ).toEqual([
      darkTheme.colors.volumeUp,
      darkTheme.colors.volumeDown,
      darkTheme.colors.volumeNeutral,
    ])
  })

  it('appends the alpha suffix after the resolved theme color', () => {
    expect(light('@teal80')).toBe(`${lightTheme.colors.scriptPalette.teal}80`)
    expect(dark('@redcc')).toBe(`${darkTheme.colors.scriptPalette.red}cc`)
  })

  it('passes CSS colors through untouched', () => {
    for (const value of ['#808080', 'rgba(0, 0, 0, 0.4)', 'red', '']) {
      expect(light(value)).toBe(value)
    }
  })

  it('rejects unknown aliases instead of falling back', () => {
    expect(() => light('@chartreuse')).toThrow(TypeError)
    expect(() => light('@red8')).toThrow(TypeError)
    expect(() => light('@')).toThrow(TypeError)
  })
})

describe('scriptColorTokenCssVar', () => {
  it('maps theme token paths to CSS variables and ignores other colors', () => {
    expect(scriptColorTokenCssVar('@token:foreground')).toBe('var(--klc-color-foreground)')
    expect(scriptColorTokenCssVar('@token:text.secondary')).toBe('var(--klc-color-text-secondary)')
    expect(scriptColorTokenCssVar('@token:volumeProfile.pointOfControl')).toBe(
      'var(--klc-color-volume-profile-point-of-control)',
    )
    expect(scriptColorTokenCssVar('@teal')).toBeNull()
    expect(scriptColorTokenCssVar('#123456')).toBeNull()
    expect(scriptColorTokenCssVar('@token:')).toBeNull()
  })
})
