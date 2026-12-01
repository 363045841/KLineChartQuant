/** 新建警报草稿：默认品种、同脚本多实例与跨品种创建。 */
import { describe, expect, it } from 'vitest'
import { useAlertDraft } from '@vue-src/composables/alerts/useAlertDraft.js'
import {
  BTC,
  createAlertTestContext,
  CURRENT,
  draft,
  ETH,
  settle,
} from './helpers/alertTestKit.js'
import { effectScope } from 'vue'

async function setup() {
  const context = createAlertTestContext()
  context.registerScript()
  const backend = await context.createBackend()
  const scope = effectScope()
  const draftState = scope.run(() =>
    useAlertDraft({
      alerts: () => backend.service,
      currentSpec: () => CURRENT,
    }),
  )
  if (!draftState) throw new Error('Alert draft scope did not run')
  return {
    service: backend.service,
    draft: draftState,
    scriptDefinition: context.scriptDefinition,
    async dispose() {
      scope.stop()
      await backend.dispose()
    },
  }
}

describe('useAlertDraft', () => {
  it('defaults to the current instrument and creates the rule there', async () => {
    const { service, draft: state, scriptDefinition, dispose } = await setup()
    try {
      expect(state.instrument.value?.id).toBe(BTC.id)
      state.selectScript(scriptDefinition())
      expect(state.canAdd.value).toBe(true)
      expect(state.confirm()).toBe(true)
      await settle()

      const rules = service.list()
      expect(rules).toHaveLength(1)
      expect(rules[0]?.editorKind).toBe('script')
      expect(rules[0]?.instrument.id).toBe(BTC.id)
      expect(rules[0]?.period).toBe('1min')
    } finally {
      await dispose()
    }
  })

  it('creates another instance without changing the existing rule', async () => {
    const { service, draft: state, scriptDefinition, dispose } = await setup()
    try {
      const existing = service.create({ ...draft(CURRENT), enabled: false })
      state.selectScript(scriptDefinition())
      expect(state.confirm()).toBe(true)
      await settle()

      expect(service.list()).toHaveLength(2)
      expect(service.get(existing.id)?.enabled).toBe(false)
    } finally {
      await dispose()
    }
  })

  it('creates on another instrument chosen from search', async () => {
    const { service, draft: state, scriptDefinition, dispose } = await setup()
    try {
      state.selectScript(scriptDefinition())
      state.selectInstrument(ETH)
      expect(state.confirm()).toBe(true)
      await settle()

      expect(service.list().map((rule) => rule.instrument.symbol)).toEqual(['ETHUSDT'])
    } finally {
      await dispose()
    }
  })

  it('reset clears the script, returns to the current instrument and blocks submit', async () => {
    const { service, draft: state, scriptDefinition, dispose } = await setup()
    try {
      state.selectScript(scriptDefinition())
      state.selectInstrument(ETH)
      state.reset()

      expect(state.selectedScript.value).toBeNull()
      expect(state.instrument.value?.id).toBe(BTC.id)
      expect(state.canAdd.value).toBe(false)
      expect(state.confirm()).toBe(false)
      expect(service.list()).toHaveLength(0)
    } finally {
      await dispose()
    }
  })
})
