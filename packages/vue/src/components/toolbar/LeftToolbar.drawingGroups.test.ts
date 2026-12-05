/** 绘图工具菜单：一级大类 + section 标题，选择工具仍走 selectTool。 */
import { resolveDrawingToolbar } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import LeftToolbar from './LeftToolbar.vue'

describe('LeftToolbar 绘图分组', () => {
  it('renders big groups with section headings and selects a section tool', async () => {
    const wrapper = mount(LeftToolbar, {
      attachTo: document.body,
      props: { drawingToolId: 'trend-line' },
      global: { stubs: { ChartSettingsDialog: true } },
    })
    try {
      for (const label of ['线条工具', '斐波那契与江恩工具', '形态工具', '测量工具', '形状工具']) {
        expect(wrapper.get(`[aria-label="${label}"]`)).toBeTruthy()
      }

      await wrapper.get('[aria-label="形态工具"]').trigger('click')
      await nextTick()
      const headings = [...document.body.querySelectorAll('.drop-menu__heading')].map((element) =>
        element.textContent?.trim(),
      )
      expect(headings).toEqual(['基础形态', '艾略特', '谐波'])

      const patterns = resolveDrawingToolbar().find((group) => group.id === 'patterns')!
      const elliott = patterns.sections.find((section) => section.id === 'elliott')!
      const tool = elliott.tools[0]!
      const button = [
        ...document.body.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]'),
      ].find((item) => item.textContent?.trim() === tool.label)
      expect(button).toBeDefined()
      button?.click()
      await nextTick()
      expect(wrapper.emitted('selectTool')).toEqual([[tool.kind]])
    } finally {
      wrapper.unmount()
    }
  })
})
