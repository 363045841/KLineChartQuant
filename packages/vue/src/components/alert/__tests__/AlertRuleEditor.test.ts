/** 同一个 PriceAlert 脚本可创建两种警报实例，编辑器由实例字段决定。 */
import { readFileSync } from 'node:fs'
import { URL as NodeURL } from 'node:url'
import { createAlertCatalog, PRICE_ALERT_ID } from '@363045841yyt/klinechart-core/controllers'
import { createScriptService } from '@363045841yyt/klinechart-script-chart'
import AlertRuleEditor from '@vue-src/components/alert/AlertRuleEditor.vue'
import PriceAlertDialog from '@vue-src/components/alert/PriceAlertDialog.vue'
import ParamsDialog from '@vue-src/components/params/impl/ParamsDialog.vue'
import { createAlertTestContext, CURRENT, draft } from '@vue-src/composables/alerts/__tests__/helpers/alertTestKit.js'
import { usePriceAlertForm } from '@vue-src/composables/alerts/usePriceAlertForm.js'
import { mount } from '@vue/test-utils'
import { expect, it } from 'vitest'
import { testScriptPool } from '../../../../../script-chart/src/scripts/__tests__/helpers/scriptTestPool.js'

const SOURCE = readFileSync(new NodeURL('../../../../../script/scripts/price-alert.ts', import.meta.url), 'utf8')

it('opens the original preset form for the preset and raw parameters for the script instance', async () => {
  const context = createAlertTestContext()
  const scripts = await createScriptService([], {
    definitions: context.definitions,
    builtinSources: [SOURCE],
    persistence: { load: async () => null, save: async () => true },
    createWorkerPool: testScriptPool,
  })
  const backend = await context.createBackend()
  const alerts = backend.service
  try {
    const script = createAlertCatalog(context.definitions).peek().find(({ id }) => id === PRICE_ALERT_ID)
    if (!script) throw new Error('Missing built-in price alert')
    const spec = { ...CURRENT, instrument: { ...CURRENT.instrument, marketModelId: 'ashare' } }
    const form = usePriceAlertForm(
      alerts,
      script,
      { mode: 'create', spec, priceText: '100.00' },
      {
        sample: { timestamp: 1, open: 99, high: 101, low: 98, close: 100, volume: 1000 },
      },
    )
    expect(form.draft.expires).toBe('never')
    expect(form.draft.expiresAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(Math.abs(Date.parse(form.draft.expiresAt) - (Date.now() + 86_400_000))).toBeLessThan(60_000)
    expect(form.expirationMin).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/)
    expect(form.expirationPresets.map((preset) => preset.days)).toEqual([1, 3, 7])
    expect(form.preview.value).toContain('BTCUSDT')
    expect(form.preview.value).toContain('100.00')
    form.setExpiration(3)
    expect(form.draft.expires).toBe('date')
    expect(Math.abs(Date.parse(form.draft.expiresAt) - (Date.now() + 3 * 86_400_000))).toBeLessThan(60_000)
    form.selectCondition('进入通道')
    form.selectFrequency('per-bar-close')
    form.draft.period = 'D'
    form.draft.activeSession = '自定义时段'
    form.draft.start = '23:00'
    form.draft.end = '01:00'
    form.draft.weekdays = ['2', '4']
    form.draft.channels = ['sound']
    form.draft.expires = 'date'
    form.draft.expiresAt = '2100-01-02T10:11:12.123'
    form.draft.message = '{{ticker}} {{interval}} {{close}}'
    form.name.value = '夜盘通道'
    form.submit()

    const preset = alerts.list()[0]
    if (!preset) throw new Error('Missing preset instance')
    expect(preset).toMatchObject({ editorKind: 'price-alert', definitionId: script.id, inputs: { lower: 99, upper: 101 } })
    expect(preset.message).toBe('{{ticker}} {{interval}} {{close}}')
    const moved = alerts.update(preset.id, { inputs: { ...preset.inputs, upper: 104.25 } })
    const raw = alerts.create({ ...draft(spec), definitionId: script.id, inputs: { price: 130 } })

    const wrapper = mount(AlertRuleEditor, {
      props: { editor: { alerts, rule: moved, script } },
      global: { stubs: { PriceAlertDialog: true, ParamsDialog: true } },
    })
    try {
      const target = wrapper.getComponent(PriceAlertDialog).props('target')
      expect(wrapper.findComponent(ParamsDialog).exists()).toBe(false)
      const edit = usePriceAlertForm(alerts, script, target, {})
      expect(edit.draft).toMatchObject({
        condition: { id: '进入通道' }, lower: '99', upper: '104.25', period: 'D',
        activeSession: '自定义时段', start: '23:00', end: '01:00', weekdays: ['2', '4'],
        channels: ['sound'], expires: 'date', expiresAt: '2100-01-02T10:11:12.123',
      })
      expect(edit.draft.frequency).toBe('per-bar-close')
      expect(edit.draft.message).toBe('{{ticker}} {{interval}} {{close}}')
      expect(edit.name.value).toBe('夜盘通道')
      edit.draft.lower = '98'
      edit.draft.message = '{{ticker}} {{close}}'
      edit.draft.expires = 'never'
      edit.submit()
      expect(alerts.list()).toHaveLength(2)
      expect(alerts.get(preset.id)).toMatchObject({
        editorKind: 'price-alert', expiresAt: undefined,
        inputs: { lower: 98, upper: 104.25, customSession: '2300-0100:24' },
      })
      expect(alerts.get(preset.id)?.message).toBe('{{ticker}} {{close}}')

      await wrapper.setProps({ editor: { alerts, rule: raw, script } })
      expect(wrapper.findComponent(PriceAlertDialog).exists()).toBe(false)
      const params = wrapper.getComponent(ParamsDialog)
      expect(params.props('values')).toMatchObject({ price: 130 })
      params.vm.$emit('confirm', { price: 131 })
      expect(alerts.get(raw.id)?.inputs).toEqual({ price: 131 })
      expect(wrapper.emitted('close')).toHaveLength(1)
    } finally {
      wrapper.unmount()
    }
  } finally {
    await backend.dispose()
    scripts.dispose()
  }
})
