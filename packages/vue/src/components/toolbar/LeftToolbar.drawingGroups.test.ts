/** 绘图大类：图标、菜单勾选与主按钮都由组的主工具投影驱动。 */

import type { DrawingToolId } from '@363045841yyt/klinechart-core/engine/drawing'
import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { DRAWING_TOOL_ICON_SPECS } from './icons/drawingToolIcons.js'
import LeftToolbar from './LeftToolbar.vue'

/** 挂载工具栏；菜单通过 teleport 渲染到 body。 */
function mountToolbar(
  drawingToolId: DrawingToolId,
  groupMemory: Readonly<
    Partial<
      Record<
        import('@363045841yyt/klinechart-core/engine/drawing').DrawingToolbarGroupId,
        DrawingToolId
      >
    >
  > = {},
): VueWrapper {
  return mount(LeftToolbar, {
    attachTo: document.body,
    props: { drawingToolId, groupMemory },
    global: { stubs: { ChartSettingsDialog: true } },
  })
}

/** 一级大类主按钮的图标路径；用于确认当前显示的是哪个工具。 */
function iconPath(wrapper: VueWrapper, label: string): string | undefined {
  return wrapper.get(`[aria-label="${label}"] path`).attributes('d')
}

/** 展开指定一级大类的工具菜单。 */
async function openGroup(wrapper: VueWrapper, title: string): Promise<void> {
  await wrapper.get(`[aria-label="${title}工具"]`).trigger('click')
  await nextTick()
}

/** 点击当前菜单里的指定文案项。 */
async function selectMenuLabel(label: string): Promise<void> {
  const button = [
    ...document.body.querySelectorAll<HTMLButtonElement>(
      '[role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"]',
    ),
  ].find((item) => item.textContent?.trim() === label)
  expect(button).toBeDefined()
  button?.click()
  await nextTick()
}

/** 当前菜单里被勾选的单选项文案。 */
function checkedLabels(): string[] {
  return [
    ...document.body.querySelectorAll<HTMLElement>('[role="menuitemradio"][aria-checked="true"]'),
  ].map((item) => item.textContent?.trim() ?? '')
}

describe('LeftToolbar 绘图分组', () => {
  it('主工具按 active → 历史 → 首个工具回落，主按钮激活主工具', async () => {
    const wrapper = mountToolbar('cursor')
    try {
      expect(iconPath(wrapper, '线条')).toBe(DRAWING_TOOL_ICON_SPECS['trend-line'].paths[0])
      expect(iconPath(wrapper, '测量')).toBe(DRAWING_TOOL_ICON_SPECS['date-price-range'].paths[0])

      await wrapper.setProps({ drawingToolId: 'horizontal-line' })
      await nextTick()
      expect(iconPath(wrapper, '线条')).toBe(DRAWING_TOOL_ICON_SPECS['horizontal-line'].paths[0])

      await wrapper.setProps({
        drawingToolId: 'position',
        groupMemory: { lines: 'horizontal-line' },
      })
      await nextTick()
      expect(iconPath(wrapper, '线条')).toBe(DRAWING_TOOL_ICON_SPECS['horizontal-line'].paths[0])
      expect(iconPath(wrapper, '测量')).toBe(DRAWING_TOOL_ICON_SPECS['position'].paths[0])

      await wrapper.get('[aria-label="线条"]').trigger('click')
      expect(wrapper.emitted('selectTool')).toEqual([['horizontal-line']])
    } finally {
      wrapper.unmount()
    }
  })

  it('菜单勾选与图标一致，选择只上报并由宿主回写', async () => {
    const wrapper = mountToolbar('trend-line')
    try {
      await openGroup(wrapper, '线条')
      expect(checkedLabels()).toEqual(['趋势线'])
      const expand = wrapper.get('[aria-label="线条工具"]')
      expect(expand.attributes('aria-expanded')).toBe('true')

      await selectMenuLabel('水平线')
      expect(wrapper.emitted('selectTool')).toEqual([['horizontal-line']])
      expect(iconPath(wrapper, '线条')).toBe(DRAWING_TOOL_ICON_SPECS['trend-line'].paths[0])
      expect(expand.attributes('aria-expanded')).toBe('false')
      // 关闭时先解析焦点目标再清空菜单状态，焦点仍回到展开按钮。
      expect(document.activeElement).toBe(expand.element)

      await wrapper.setProps({ drawingToolId: 'horizontal-line' })
      await nextTick()
      await wrapper.setProps({
        drawingToolId: 'position',
        groupMemory: { lines: 'horizontal-line' },
      })
      await nextTick()
      expect(iconPath(wrapper, '线条')).toBe(DRAWING_TOOL_ICON_SPECS['horizontal-line'].paths[0])

      await openGroup(wrapper, '线条')
      expect(checkedLabels()).toEqual(['水平线'])
    } finally {
      wrapper.unmount()
    }
  })

  it('展开菜单按 section 出标题，选择后上报对应工具', async () => {
    const wrapper = mountToolbar('trend-line')
    try {
      for (const label of ['线条工具', '斐波那契与江恩工具', '形态工具', '测量工具', '形状工具']) {
        expect(wrapper.get(`[aria-label="${label}"]`)).toBeTruthy()
      }

      await openGroup(wrapper, '形态')
      const headings = [...document.body.querySelectorAll('.drop-menu__heading')].map((element) =>
        element.textContent?.trim(),
      )
      expect(headings).toEqual(['基础形态', '艾略特', '谐波'])

      await selectMenuLabel('艾略特推动浪')
      expect(wrapper.emitted('selectTool')).toEqual([['elliott-impulse']])
    } finally {
      wrapper.unmount()
    }
  })
})
