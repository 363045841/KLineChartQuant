/** 指标选择弹窗：compact 使用 Navigator 根屏与历史返回，宽屏默认展示指标列表。 */
import { createDefinitionRegistry } from '@363045841yyt/klinechart-core'
import { mount } from '@vue/test-utils'
import IndicatorSelector from '@vue-src/components/indicator/IndicatorSelector.vue'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { afterEach, expect, it, onTestFinished } from 'vitest'

const ORIGINAL_WIDTH = window.innerWidth

afterEach(() => {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: ORIGINAL_WIDTH })
})

const BaseModalStub = {
  props: ['open'],
  template: '<section v-if="open"><slot /></section>',
}

function mountSelector(width: number) {
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: width })
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  runtime.service.push({ kind: 'indicatorSelector' })
  const wrapper = mount(IndicatorSelector, {
    props: {
      definitions: createDefinitionRegistry(),
      scriptsEnabled: true,
      replaceRole: 'sub',
    },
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

it('shows Navigator root on compact and enters list page through history', async () => {
  const { wrapper, navigation } = mountSelector(390)

  expect(wrapper.text()).toContain('指标')
  expect(wrapper.findAll('.navigator-item').map((item) => item.text())).toEqual([
    '收藏指标',
    '指标',
    '用户自定义脚本',
  ])
  expect(wrapper.find('.navigator-detail').exists()).toBe(false)

  const favorites = wrapper.findAll('.navigator-item')[0]!
  await favorites.trigger('click')
  expect(navigation.layers.value.at(-1)).toEqual({
    kind: 'indicatorSelector',
    target: { page: 'favorites' },
  })
  expect(wrapper.find('.navigator-detail').exists()).toBe(true)
  expect(wrapper.text()).toContain('暂无收藏指标')

  const back = wrapper.get('[aria-label="返回"]')
  await back.trigger('click')
  expect(navigation.layers.value).toEqual([{ kind: 'indicatorSelector' }])
  expect(wrapper.find('.navigator-detail').exists()).toBe(false)
})

it('shows default indicators page in wide layout', () => {
  const { wrapper } = mountSelector(1024)

  expect(wrapper.find('.navigator-detail').exists()).toBe(true)
  expect(wrapper.get('.indicator-list__title').text()).toBe('指标')
  expect(wrapper.text()).toContain('暂无可用指标')
})
