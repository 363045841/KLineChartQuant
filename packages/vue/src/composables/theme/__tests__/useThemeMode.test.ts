/** 明暗模式契约：缺少宿主提供者时显式失败，避免消费组件静默降级。 */
import { expect, it, vi } from 'vitest'
import { useThemeMode } from '../useThemeMode.js'

it('宿主未提供明暗模式上下文时显式抛错', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  try {
    expect(() => useThemeMode()).toThrow('Theme mode was not provided by the host')
  } finally {
    warn.mockRestore()
  }
})
