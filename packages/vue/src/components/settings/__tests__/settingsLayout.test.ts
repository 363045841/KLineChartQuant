/** 设置响应式布局纯阈值测试。 */
import { describe, expect, it } from 'vitest'
import { resolveSettingsLayout } from '../impl/settingsLayout.js'

describe('resolveSettingsLayout', () => {
  it.each<readonly [number, 'compact' | 'wide']>([
    [320, 'compact'],
    [719, 'compact'],
    [720, 'wide'],
    [1280, 'wide'],
  ])('maps width %i to %s', (width, expected) => {
    expect(resolveSettingsLayout(width)).toBe(expected)
  })
})
