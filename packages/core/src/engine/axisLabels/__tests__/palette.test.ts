/** 轴列文字色必须读取最终主题中的专用 Token，不绕行其他语义色。 */
import { describe, expect, it } from 'vitest'
import { resolveThemeColors } from '@/foundation/tokens/index.js'
import { resolveAxisPalette } from '../index.js'

describe('resolveAxisPalette', () => {
  it('读取坐标文字与光标标签文字的用户覆盖', () => {
    const settings = {
      dark: { axisText: '#112233', crosshairLabelText: '#445566' },
    }
    const colors = resolveThemeColors('dark', false, settings)
    expect(resolveAxisPalette(colors)).toEqual({
      text: '#112233',
      onBackground: '#445566',
    })
  })
})
