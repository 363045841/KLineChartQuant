/** 侧栏模板入口：价格取图表末根收盘价，条件缺失时不提供创建入口。 */
import { PRICE_ALERT_ID } from '@363045841yyt/klinechart-core/controllers'
import { describe, expect, it } from 'vitest'
import { computed } from 'vue'
import { useAlertTemplateDraft } from '../useAlertTemplateDraft.js'
import { createAlertTestContext, CURRENT } from './helpers/alertTestKit.js'

/** 注册内置价格模板；测试只关心目录项存在，不执行模板脚本。 */
function registerTemplate(context: ReturnType<typeof createAlertTestContext>): void {
  expect(context.definitions.register([{
    kind: 'descriptor',
    candidate: { key: PRICE_ALERT_ID, origin: 'third-party', identity: 'native' },
    descriptor: {
      kind: 'alert', source: 'script', frequency: 'once', name: PRICE_ALERT_ID,
      displayName: '价格警报', category: 'sub', defaultPaneId: 'sub_alert',
      defaultInputs: { price: 100 },
    },
  }]).failures).toEqual([])
}

async function setup(options: { price?: number; template?: boolean } = {}) {
  const context = createAlertTestContext()
  if (options.template !== false) registerTemplate(context)
  const backend = await context.createBackend()
  const close = computed(() => options.price)
  const draft = useAlertTemplateDraft(
    () => backend.service,
    () => CURRENT,
    () => close.value,
    context.definitions,
  )
  return { draft, dispose: backend.dispose }
}

describe('useAlertTemplateDraft', () => {
  it('prefills the built-in template with the last close', async () => {
    const { draft, dispose } = await setup({ price: 123.456 })
    try {
      expect(draft.value).toMatchObject({
        script: { id: PRICE_ALERT_ID },
        target: {
          mode: 'create',
          priceText: '123.46',
          spec: { period: '1min', adjust: 'none' },
        },
      })
    } finally {
      await dispose()
    }
  })

  it.each([
    { name: '没有收盘价', price: undefined, template: true },
    { name: '模板未注册', price: 100, template: false },
  ])('$name 时不提供创建入口', async ({ price, template }) => {
    const { draft, dispose } = await setup({ price, template })
    try {
      expect(draft.value).toBeNull()
    } finally {
      await dispose()
    }
  })
})
