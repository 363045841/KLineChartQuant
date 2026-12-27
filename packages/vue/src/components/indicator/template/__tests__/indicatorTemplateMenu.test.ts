// 指标模板弹层：验证 Navigator 页面、模板应用与保存校验。

import type {
  IndicatorTemplateIndicator,
  IndicatorTemplateSummary,
} from '@363045841yyt/klinechart-core/controllers'
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { mount } from '@vue/test-utils'
import IndicatorTemplateMenu from '@vue-src/components/indicator/template/impl/IndicatorTemplateMenu.vue'
import {
  describeApplyMessage,
  INDICATOR_TEMPLATE_PAGES,
  type IndicatorTemplatesController,
} from '@vue-src/composables/indicator/useIndicatorTemplates.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { describe, expect, it, onTestFinished, vi } from 'vitest'

/** 只声明模板弹层实际消费的成员，由窄端口约束完整性。 */
function createTemplateController(templates: ReadonlyArray<IndicatorTemplateSummary> = []): {
  controller: IndicatorTemplatesController
  applyTemplate: ReturnType<typeof vi.fn>
  saveTemplate: ReturnType<typeof vi.fn>
} {
  const list = createSignal<ReadonlyArray<IndicatorTemplateSummary>>(templates)
  const recent = createSignal<ReadonlyArray<string>>([])
  const currentIndicators = createSignal<ReadonlyArray<IndicatorTemplateIndicator>>([
    { id: 'MACD', label: 'MACD', count: 1 },
    { id: 'RSI', label: 'RSI', count: 2 },
  ])
  const applyTemplate = vi.fn(async () => ({ applied: 2, skipped: [] }))
  const saveTemplate = vi.fn(async () => 'id-1')
  const controller = {
    templates: list,
    recentTemplateIds: recent,
    currentIndicators,
    listTemplates: vi.fn(async () => templates),
    saveTemplate,
    renameTemplate: vi.fn(async () => undefined),
    deleteTemplate: vi.fn(async () => undefined),
    applyTemplate,
  } satisfies IndicatorTemplatesController
  return { controller, applyTemplate, saveTemplate }
}

/** BaseModal 会 Teleport 到 body，这里替换成普通容器以便断言内部结构。 */
const MODAL_STUB = {
  BaseModal: {
    props: ['open'],
    template:
      '<section v-if="open"><slot /><slot name="footer-start" /><slot name="footer-end" /></section>',
  },
}

function mountMenu(controller?: IndicatorTemplatesController) {
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  const wrapper = mount(IndicatorTemplateMenu, {
    props: controller ? { controller } : {},
    global: {
      stubs: MODAL_STUB,
      provide: { [NAVIGATION_SERVICE]: runtime.service },
    },
  })
  onTestFinished(() => {
    wrapper.unmount()
    runtime.dispose()
  })
  return { wrapper, navigation: runtime.service }
}

async function openMenu(controller: IndicatorTemplatesController) {
  const mounted = mountMenu(controller)
  await mounted.wrapper.get('button[aria-label="指标模板"]').trigger('click')
  await mounted.wrapper.vm.$nextTick()
  return mounted
}

/** 按 Navigator 页面名称切换页面。 */
async function selectPage(wrapper: ReturnType<typeof mountMenu>['wrapper'], label: string) {
  const target = wrapper
    .findAll('.navigator-item')
    .find((item) => item.text().includes(label))
  if (!target) throw new Error(`Missing navigator page ${label}`)
  await target.trigger('click')
  await wrapper.vm.$nextTick()
}

describe('指标模板弹层', () => {
  it('指标按钮只触发指标选择，模板按钮打开 Navigator 弹层', async () => {
    const { controller } = createTemplateController()
    const { wrapper } = mountMenu(controller)

    await wrapper.get('button[aria-label="指标"]').trigger('click')
    expect(wrapper.emitted('toggleIndicator')).toHaveLength(1)
    expect(wrapper.find('.navigator-panel').exists()).toBe(false)

    await wrapper.get('button[aria-label="指标模板"]').trigger('click')
    expect(wrapper.find('.navigator-panel').exists()).toBe(true)
    expect(wrapper.find('[role="tablist"]').exists()).toBe(false)
    expect(wrapper.get('button[aria-label="指标模板"]').attributes('aria-expanded')).toBe('true')
  })

  it('控制器尚未就绪时只禁用模板按钮', () => {
    const { wrapper } = mountMenu()
    expect(wrapper.get('button[aria-label="指标模板"]').attributes('disabled')).toBeDefined()
    expect(wrapper.get('button[aria-label="指标"]').attributes('disabled')).toBeUndefined()
  })

  it('默认显示「指标」页面，含保存入口与打开模板入口', async () => {
    const { wrapper } = await openMenu(createTemplateController().controller)

    expect(wrapper.text()).toContain('保存指标模板')
    expect(wrapper.text()).toContain('打开模板')
  })

  it('进入「模板」页面后列出模板与指标摘要', async () => {
    const { controller } = createTemplateController([
      { id: 'a', name: 'A股', labels: ['MACD', 'RSI x 2'], instanceCount: 3 },
      { id: 'b', name: '加密', labels: ['BOLL'], instanceCount: 1 },
    ])
    const { wrapper } = await openMenu(controller)

    await selectPage(wrapper, '模板')

    expect(wrapper.text()).toContain('A股')
    expect(wrapper.text()).toContain('MACD')
    expect(wrapper.text()).toContain('RSI x 2')
    expect(wrapper.text()).toContain('加密')
  })

  it('点击模板行调用应用，成功后不展示恢复提示', async () => {
    const { controller, applyTemplate } = createTemplateController([
      { id: 'a', name: 'A股', labels: ['MACD'], instanceCount: 1 },
    ])
    const { wrapper } = await openMenu(controller)
    await selectPage(wrapper, '模板')

    await wrapper.get('.indicator-template__item-main').trigger('click')
    await vi.waitFor(() => expect(applyTemplate).toHaveBeenCalledWith({ id: 'a' }))
    await wrapper.vm.$nextTick()
    expect(wrapper.text()).not.toContain('已应用模板')
  })

  it('不兼容模板显示原因并禁用应用', async () => {
    const { controller, applyTemplate } = createTemplateController([
      {
        id: 'future',
        name: '未来模板',
        labels: [],
        instanceCount: 0,
        unavailableReason: '模板版本 99 不兼容',
      },
    ])
    const { wrapper } = await openMenu(controller)
    await selectPage(wrapper, '模板')

    const row = wrapper.get('.indicator-template__item-main')
    expect(row.text()).toContain('模板版本 99 不兼容')
    expect(row.attributes('disabled')).toBeDefined()
    await row.trigger('click')
    expect(applyTemplate).not.toHaveBeenCalled()
  })

  it('Navigator 搜索匹配模板并在结果页定位模板', async () => {
    const { controller } = createTemplateController([
      { id: 'a', name: 'A股', labels: ['MACD'], instanceCount: 1 },
      { id: 'b', name: '加密', labels: ['BOLL'], instanceCount: 1 },
    ])
    const { wrapper } = await openMenu(controller)

    await wrapper.get('input[placeholder="搜索指标模板..."]').setValue('加密')
    const result = wrapper.findAll('.navigator-results__item')
    expect(result.some((item) => item.text().includes('加密'))).toBe(true)
    expect(result.some((item) => item.text().includes('A股'))).toBe(false)

    await result.find((item) => item.text().includes('加密'))!.trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.findAll('.indicator-template__item-main')).toHaveLength(2)
  })

  it('保存对话框展示当前指标摘要，名称为空时保存按钮禁用', async () => {
    const { controller, saveTemplate } = createTemplateController()
    const { wrapper } = await openMenu(controller)

    const saveRow = wrapper
      .findAll('.indicator-template__row')
      .find((row) => row.text().includes('保存指标模板'))
    if (!saveRow) throw new Error('Missing save template row')
    await saveRow.trigger('click')
    await wrapper.vm.$nextTick()

    expect(wrapper.text()).toContain('MACD')
    expect(wrapper.text()).toContain('RSI x 2')
    const saveButton = wrapper
      .findAll('button')
      .find((button) => button.text() === '保存' && button.attributes('type') === 'submit')
    expect(saveButton?.attributes('disabled')).toBeDefined()
    expect(saveTemplate).not.toHaveBeenCalled()
  })

  it('应用结果文案点名无法加载的指标', () => {
    expect(describeApplyMessage(1, [])).toBe('')
    expect(describeApplyMessage(1, ['gone', 'lost'])).toBe(
      '已恢复 1 个指标，2 个无法加载：gone、lost',
    )
  })

  it('页面常量顺序保持稳定', () => {
    expect(Object.values(INDICATOR_TEMPLATE_PAGES)).toEqual(['indicators', 'templates'])
  })
})
