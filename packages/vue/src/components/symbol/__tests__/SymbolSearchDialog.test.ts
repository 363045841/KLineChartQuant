/** 品种搜索弹窗：验证品类 chips、聚合源选择、操作插槽与结果列表交互。 */
import type { InstrumentDescriptor } from '@363045841yyt/klinechart-core/market-data'
import SymbolSearchDialog from '@vue-src/components/symbol/SymbolSearchDialog.vue'
import { SYMBOL_CATEGORY_OPTIONS } from '@vue-src/components/symbol/symbolCategories.js'
import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'

const ITEM: InstrumentDescriptor = {
  id: 'btc',
  source: 'test',
  symbol: 'BTCUSDT',
  name: 'Bitcoin',
  instrumentType: 'crypto',
  exchange: 'BINANCE',
  capabilities: {
    bars: { periods: ['1', 'D'], adjustments: ['none'] },
  },
}

const BaseModalStub = {
  props: ['open'],
  template: '<section v-if="open"><slot /></section>',
}

const DropMenuStub = {
  name: 'DropMenu',
  props: ['label', 'triggerValue', 'groups'],
  template: '<button class="source-drop-menu">{{ triggerValue }}</button>',
}

function mountDialog(
  overrides: Partial<{
    query: string
    activeSource: string
    activeCategory: (typeof SYMBOL_CATEGORY_OPTIONS)[number]['id']
  }> = {},
) {
  const onSelect = vi.fn()
  const wrapper = mount(SymbolSearchDialog, {
    props: {
      open: true,
      query: overrides.query ?? '',
      activeSource: overrides.activeSource ?? 'all',
      activeCategory: overrides.activeCategory ?? 'all',
      sources: [
        { id: 'all', label: '全部' },
        { id: 'binance', label: 'Binance' },
      ],
      results: [ITEM],
      selectedKeys: new Set<string>(),
      'onUpdate:query': () => undefined,
      'onUpdate:activeSource': () => undefined,
      'onUpdate:activeCategory': () => undefined,
      onSelect,
      onClose: () => undefined,
    },
    global: { stubs: { BaseModal: BaseModalStub, DropMenu: DropMenuStub } },
    slots: {
      actions: '<button class="manage-sources">管理聚合源</button>',
    },
  })
  return { wrapper, onSelect }
}

it('renders supported category chips, source select and action slot', () => {
  const { wrapper } = mountDialog({ activeCategory: 'stock' })

  const chips = wrapper.findAll('.symbol-search-dialog__chip')
  expect(chips.map((chip) => chip.text())).toEqual(
    SYMBOL_CATEGORY_OPTIONS.map((option) => option.label),
  )
  expect(chips.find((chip) => chip.text() === '股票')?.classes()).toContain('is-active')
  expect(wrapper.get('.manage-sources').text()).toBe('管理聚合源')
  const menu = wrapper.getComponent(DropMenuStub)
  expect(menu.props('triggerValue')).toBe('聚合源：全部')
  expect(menu.props('groups')).toEqual([
    {
      id: 'aggregation-sources',
      label: '聚合源',
      items: [
        { id: 'all', label: '全部', checked: true, selection: 'radio' },
        { id: 'binance', label: 'Binance', checked: false, selection: 'radio' },
      ],
    },
  ])
})

it('emits category and source updates from filter controls', async () => {
  const onCategory = vi.fn()
  const onSource = vi.fn()
  const { wrapper } = mountDialog()
  await wrapper.setProps({
    'onUpdate:activeCategory': onCategory,
    'onUpdate:activeSource': onSource,
  })

  await wrapper.findAll('.symbol-search-dialog__chip')[2]!.trigger('click')
  expect(onCategory).toHaveBeenCalledWith('fund')

  wrapper.getComponent(DropMenuStub).vm.$emit('select', 'aggregation-sources', 'binance')
  expect(onSource).toHaveBeenCalledWith('binance')
})

it('emits selected result and exposes trailing action slot', async () => {
  const { wrapper, onSelect } = mountDialog()

  await wrapper.get('.symbol-search-dialog__select').trigger('click')
  expect(onSelect).toHaveBeenCalledWith(ITEM)
  expect(wrapper.get('.symbol-search-dialog__code').text()).toBe('BTCUSDT')
})
