/** 警报脚本选择弹窗：目录来自 Core，搜索与选择走公共 Navigator 与历史层。 */
import { createAlertCatalog } from '@363045841yyt/klinechart-core/controllers'
import { mount } from '@vue/test-utils'
import AlertScriptSelector from '@vue-src/components/alert/AlertScriptSelector.vue'
import {
  type AlertTestContext,
  createRegisteredAlertTestContext,
} from '@vue-src/composables/alerts/__tests__/helpers/alertTestKit.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { beforeEach, expect, it, onTestFinished } from 'vitest'

let context: AlertTestContext

beforeEach(() => {
  context = createRegisteredAlertTestContext()
})

const BaseModalStub = {
  props: { open: Boolean },
  template: '<div v-if="open"><slot /></div>',
}

function mountSelector(definitionId: string | null = null) {
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  runtime.service.push({ kind: 'alertScriptSelector' })
  const wrapper = mount(AlertScriptSelector, {
    props: { definitionId, definitions: context.definitions },
    global: {
      stubs: { BaseModal: BaseModalStub },
      provide: { [NAVIGATION_SERVICE]: runtime.service },
    },
  })
  onTestFinished(() => {
    wrapper.unmount()
    runtime.dispose()
  })
  return { wrapper, navigation: runtime.service }
}

it('lists scripts from the Core catalog and marks the current selection', () => {
  const script = createAlertCatalog(context.definitions)()[0]
  if (!script) throw new Error('Alert script fixture is missing')

  const { wrapper } = mountSelector(script.id)

  expect(wrapper.findAll('.alert-script-row__main')).toHaveLength(1)
  expect(wrapper.text()).toContain(script.label)
  expect(wrapper.find('.alert-script-row__check').exists()).toBe(true)
})

it('finds scripts through the Navigator search and reports empty results', async () => {
  const { wrapper } = mountSelector()
  const search = wrapper.get('input')

  await search.setValue('价格')
  expect(wrapper.findAll('.navigator-results__item')).toHaveLength(1)

  await search.setValue('不存在的脚本')
  expect(wrapper.findAll('.navigator-results__item')).toHaveLength(0)
  expect(wrapper.get('.navigator-results__empty').text()).toContain('未找到匹配的警报脚本')
})

it('emits the chosen definition and closes the history layer', async () => {
  const script = createAlertCatalog(context.definitions)()[0]
  if (!script) throw new Error('Alert script fixture is missing')
  const { wrapper, navigation } = mountSelector()

  await wrapper.get('.alert-script-row__main').trigger('click')

  expect(wrapper.emitted('select')?.[0]).toEqual([{ id: script.id, label: script.label }])
  expect(navigation.layers.value).toEqual([])
})

it('does not select when the description trigger is clicked', async () => {
  const { wrapper } = mountSelector()

  await wrapper.get('button[aria-label^="查看指标说明："]').trigger('click')

  expect(wrapper.emitted('select')).toBeUndefined()
})
