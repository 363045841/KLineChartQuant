/**
 * MarketScreenerDrawer 组件测试：验证资产池切换、d3-hierarchy 热力图渲染与点击切图输出标准 InstrumentDescriptor。
 */
import { createInMemoryScreenerSource } from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import { resetTooltipGroup } from '@vue-src/composables/ui/useTooltip.js'
import { afterEach, describe, expect, it } from 'vitest'
import MarketScreenerDrawer from '../MarketScreenerDrawer.vue'

afterEach(() => {
  resetTooltipGroup()
})

describe('MarketScreenerDrawer', () => {
  it('展示三市场筛选行、支持切换至 Squarified Treemap 热图，点击色块发出带 marketModelId 的品种描述', async () => {
    const source = createInMemoryScreenerSource()
    const wrapper = mount(MarketScreenerDrawer, {
      props: {
        runtime: null,
        source,
      },
    })
    await flushPromises()

    // 默认沪深池包含茅台/中芯国际等核心标的
    expect(wrapper.text()).toContain('中芯国际')

    // 切换至美股池并进入热力图视图
    await wrapper.get('[aria-label="美股科技 (US)"]').trigger('click')
    await flushPromises()
    await wrapper.get('[aria-label="板块市值热图"]').trigger('click')
    await flushPromises()

    const cells = wrapper.findAll('.treemap-cell')
    expect(cells.length).toBeGreaterThan(5)

    const nvdaBtn = cells.find((el) => el.text().includes('NVDA'))
    expect(nvdaBtn).toBeDefined()
    await nvdaBtn!.trigger('click')

    const emitted = wrapper.emitted('select-symbol')?.at(-1)?.[0]
    expect(emitted).toMatchObject({
      id: 'tradingview:NASDAQ:NVDA',
      symbol: 'NVDA',
      source: 'tradingview',
      marketModelId: 'US',
    })
    wrapper.unmount()
  })
})
