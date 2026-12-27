/**
 * 轴布局控件层测试：直接消费 Core 轴带快照的矩形与 corner 类型，不在 Vue 重新拼装。
 */
import type { ChartAxisBand } from '@363045841yyt/klinechart-core/controllers'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import PaneAxisControls from './PaneAxisControls.vue'

const BAND: ChartAxisBand = {
  key: 'corner-right-main',
  kind: 'corner',
  side: 'right',
  top: 408,
  height: 24,
  columns: [
    { axisId: 'axis:main:price', side: 'right', left: 0, width: 64 },
    { axisId: 'axis:main:indicator', side: 'right', left: 64, width: 32 },
  ],
}

describe('PaneAxisControls', () => {
  it('renders the band rect and column rects exactly from the Core snapshot', () => {
    const wrapper = mount(PaneAxisControls, {
      props: { controller: null, band: BAND, hostWidth: 96, hoveredAxisId: null },
      global: { stubs: { BaseTooltip: { template: '<slot />' } } },
    })
    try {
      const layer = wrapper.get('.pane-axis-controls').element as HTMLElement
      expect(layer.style.top).toBe('408px')
      expect(layer.style.height).toBe('24px')
      expect(layer.style.width).toBe('96px')
      const settings = wrapper.findAll('.pane-axis-settings')
      expect(settings).toHaveLength(2)
      expect(settings[0]!.classes('is-corner')).toBe(true)
      expect((settings[0]!.element as HTMLElement).style.left).toBe('0px')
      expect((settings[0]!.element as HTMLElement).style.width).toBe('64px')
      expect((settings[1]!.element as HTMLElement).style.left).toBe('64px')
      expect((settings[1]!.element as HTMLElement).style.width).toBe('32px')
    } finally {
      wrapper.unmount()
    }
  })
})
