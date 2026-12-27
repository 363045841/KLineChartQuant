/** 移动端周期面板：复用 ModalSheet 分组列表并上报周期/复权/时间范围选择。 */
import {
  KLineAdjustment,
  KLinePeriod,
} from '@363045841yyt/klinechart-core/market-data'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import MobilePeriodSheet from '../impl/MobilePeriodSheet.vue'

afterEach(() => {
  document.body.innerHTML = ''
  window.history.replaceState(null, '')
})

describe('MobilePeriodSheet', () => {
  it('opens as a base modal sheet and emits level, adjustment and range actions', async () => {
    const wrapper = mount(MobilePeriodSheet, {
      attachTo: document.body,
      props: {
        open: true,
        level: KLinePeriod.Daily,
        supportedLevels: [KLinePeriod.Daily, KLinePeriod.Min60],
        adjust: KLineAdjustment.None,
        supportedAdjustments: [KLineAdjustment.None],
        controller: null,
        supportedPeriods: [KLinePeriod.Daily],
      },
    })
    try {
      await vi.waitFor(() => {
        const dialog = document.querySelector<HTMLDialogElement>('.base-modal--sheet')
        expect(dialog?.open).toBe(true)
      })
      const dialog = document.querySelector<HTMLDialogElement>('.base-modal--sheet')
      expect(dialog?.querySelector('.base-modal__surface .base-body--list .modal-sheet')).not.toBeNull()
      expect(dialog?.textContent).toContain('K 线周期')
      expect(dialog?.textContent).toContain('复权方式')
      expect(dialog?.textContent).toContain('时间范围')

      const items = () => [...(dialog?.querySelectorAll<HTMLButtonElement>('.navigator-item') ?? [])]
      items().find((item) => item.textContent?.includes('1 小时'))?.click()
      expect(wrapper.emitted('select-level')).toEqual([[KLinePeriod.Min60]])
      expect(wrapper.emitted('update:open')).toEqual([[false]])

      items().find((item) => item.textContent?.includes('不复权'))?.click()
      expect(wrapper.emitted('select-adjust')?.length).toBe(1)
    } finally {
      wrapper.unmount()
    }
  })
})
