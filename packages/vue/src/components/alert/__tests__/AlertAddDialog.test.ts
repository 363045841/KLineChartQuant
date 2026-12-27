/** 新增警报弹窗：脚本选择与商品搜索都通过统一导航 History 工作。 */

import { mount } from '@vue/test-utils'
import AlertAddDialog from '@vue-src/components/alert/AlertAddDialog.vue'
import {
  type AlertTestContext,
  CURRENT,
  createRegisteredAlertTestContext,
} from '@vue-src/composables/alerts/__tests__/helpers/alertTestKit.js'
import { beforeEach, expect, it } from 'vitest'

let context: AlertTestContext

beforeEach(() => {
  context = createRegisteredAlertTestContext()
})

const BaseModalStub = {
  props: { open: Boolean },
  template: '<div v-if="open"><slot /></div>',
}

/** 品种选择器只验证表单接线，不渲染其弹窗。 */
const SymbolSelectorStub = {
  name: 'SymbolSelector',
  props: [
    'symbol',
    'selectedItem',
    'symbols',
    'search',
    'aggregationSources',
    'enabledSourceNames',
    'showWatchlistAction',
    'showManageSources',
    'variant',
  ],
  template: '<div class="symbol-selector-stub" />',
}

/** 新增警报表单只需要验证脚本选择与字段接线。 */
function mountDialog() {
  return mount(AlertAddDialog, {
    props: {
      open: true,
      alerts: null,
      definitions: context.definitions,
      currentSpec: CURRENT,
      instruments: [],
      searchSymbols: async () => [],
      aggregationSources: [],
      enabledSourceNames: new Set<string>(),
    },
    global: { stubs: { BaseModal: BaseModalStub, SymbolSelector: SymbolSelectorStub } },
  })
}

it('opens the script picker and writes the chosen script into the draft', async () => {
  const wrapper = mountDialog()
  const trigger = wrapper.get('.selection-field')
  expect(trigger.text()).toContain('选择脚本')

  await trigger.trigger('click')
  const row = wrapper.find('.alert-script-row__main')
  expect(row.exists()).toBe(true)

  await row.trigger('click')
  expect(trigger.text()).toContain(context.scriptDefinition().label)
  expect(wrapper.find('.alert-script-row__main').exists()).toBe(false)
})

it('renders the symbol entry as a form field', () => {
  const wrapper = mountDialog()

  expect(wrapper.getComponent({ name: 'SymbolSelector' }).props('variant')).toBe('field')
})
