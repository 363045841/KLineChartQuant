/** 颜色预设弹窗状态：打开时编辑当前主题，修改立即提交完整颜色快照。 */
import { nextTick } from 'vue'
import { describe, expect, it, vi } from 'vitest'
import { useColorPresetDialog } from './useColorPresetDialog.js'

describe('useColorPresetDialog', () => {
  it.each(['light', 'dark'] as const)('%s 主题打开时默认编辑当前主题', async (theme) => {
    const apply = vi.fn()
    const dialog = useColorPresetDialog({ effectiveTheme: theme }, apply)
    dialog.open.value = true
    await nextTick()
    expect(dialog.editingTheme.value).toBe(theme)
  })

  it('打开后允许切换到另一主题预配置，颜色变更直接提交', () => {
    const apply = vi.fn()
    const dialog = useColorPresetDialog({ effectiveTheme: 'dark' }, apply)
    dialog.editingTheme.value = 'light'
    const next = { light: { 'ui.text': '#123456' } }
    dialog.update(next)
    expect(apply).toHaveBeenCalledWith(next)
    expect(dialog.open.value).toBe(false)
  })
})
