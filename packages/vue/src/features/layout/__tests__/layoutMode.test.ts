/** 共享响应式布局断点纯函数测试。 */
import { describe, expect, it } from 'vitest'
import { resolveLayoutMode } from '../impl/layoutMode.js'

describe('resolveLayoutMode', () => {
  it.each<readonly [number, 'compact' | 'wide']>([
    [320, 'compact'],
    [719, 'compact'],
    [720, 'wide'],
    [1280, 'wide'],
  ])('maps width %i to %s', (width, expected) => {
    expect(resolveLayoutMode(width)).toBe(expected)
  })
})
