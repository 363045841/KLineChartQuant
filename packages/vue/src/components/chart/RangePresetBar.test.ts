/** 左下栏按钮：共享按钮控件、派生高亮、分时置灰。 */
import type { SymbolSpec } from '@363045841yyt/klinechart-core'
import type { InstrumentDescriptor } from '@363045841yyt/klinechart-core/market-data'
import { KLinePeriod } from '@363045841yyt/klinechart-core/market-data'
import { mount } from '@vue/test-utils'
import { createRangePresetsController } from '@vue-src/composables/chart/__tests__/rangePresetsController.js'
import { describe, expect, it } from 'vitest'
import RangePresetBar from './RangePresetBar.vue'

const INSTRUMENT: InstrumentDescriptor = {
  id: 'mock:MAIN',
  source: 'mock',
  symbol: 'MAIN',
  name: 'MAIN',
  instrumentType: 'stock',
  exchange: 'CN',
  marketModelId: 'CN',
  capabilities: {},
}
const SPEC: SymbolSpec = { instrument: INSTRUMENT, period: KLinePeriod.Daily }

/** 构造最小控制器与预置按钮。 */
function setup() {
  const controller = createRangePresetsController()
  controller.symbols.set([SPEC])
  const wrapper = mount(RangePresetBar, {
    props: { controller, supportedPeriods: [KLinePeriod.Min60, KLinePeriod.Daily] },
  })
  return { controller, wrapper }
}

describe('RangePresetBar', () => {
  it('renders every preset through the shared button and marks the active one', async () => {
    const { controller, wrapper } = setup()
    const buttons = wrapper.findAll('.base-toggle')
    expect(buttons).toHaveLength(9)
    expect(buttons.every((button) => button.classes().includes('base-toggle--size-chip'))).toBe(
      true,
    )

    // 高亮来自 Core 派生的可见窗口，不是组件内部状态。
    controller.activeRangePreset.set('1M')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[aria-pressed="true"]').text()).toBe('1M')
  })

  it('applies the clicked preset and disables the bar until it finishes', async () => {
    const { controller, wrapper } = setup()
    let finish!: () => void
    controller.applyRangePreset.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve
        }),
    )
    const buttons = wrapper.findAll('button')

    await buttons[6]!.trigger('click')

    expect(controller.applyRangePreset).toHaveBeenCalledWith('1Y', [
      KLinePeriod.Min60,
      KLinePeriod.Daily,
    ])
    expect(buttons.every((button) => button.element.disabled)).toBe(true)
    await buttons[2]!.trigger('click')
    expect(controller.applyRangePreset).toHaveBeenCalledOnce()

    finish()
    await expect.poll(() => buttons.some((button) => button.element.disabled)).toBe(false)
  })

  it.each(['timeshare', 'fiveDayTimeShare'] as const)(
    'greys out every button outside the K-line view (%s)',
    async (mode) => {
      const { controller, wrapper } = setup()
      controller.chartMode.set(mode)
      await wrapper.vm.$nextTick()

      const buttons = wrapper.findAll('.base-toggle')
      expect(buttons.every((button) => (button.element as HTMLButtonElement).disabled)).toBe(true)
    },
  )
})
