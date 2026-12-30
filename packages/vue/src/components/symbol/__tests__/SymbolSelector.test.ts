/** 商品选择器：chip 与 field 共享同一选择会话，弹层复用专用商品搜索弹窗。 */
import type { InstrumentDescriptor } from '@363045841yyt/klinechart-core/market-data'
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import SymbolSelector from '@vue-src/components/symbol/SymbolSelector.vue'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { mount } from '@vue/test-utils'
import { expect, it, onTestFinished } from 'vitest'

const BTC: InstrumentDescriptor = {
  id: 'btc',
  source: 'test',
  symbol: 'BTCUSDT',
  name: 'Bitcoin',
  instrumentType: 'stock',
  exchange: 'SZ',
  capabilities: {
    bars: { periods: ['1', 'D'], adjustments: ['none'] },
    timeShare: true,
  },
}

/** 计算属性不是测试目标，只替掉 tooltip 的 DOM 包装。 */
const BaseTooltipStub = {
  inheritAttrs: false,
  template: '<span class="tooltip-stub"><slot /></span>',
}

/** 只观察传给专用搜索弹窗的契约，不渲染 BaseModal/Teleport。 */
const SymbolSearchDialogStub = {
  name: 'SymbolSearchDialog',
  props: [
    'open',
    'query',
    'activeSource',
    'activeCategory',
    'results',
    'sources',
    'loading',
    'error',
    'selectedKeys',
  ],
  template: '<div v-if="open" class="search-dialog-stub"><slot name="actions" /></div>',
}

function mountSelector(
  options: {
    variant?: 'chip' | 'field'
    symbol?: string
    symbols?: readonly InstrumentDescriptor[]
    selectedItem?: InstrumentDescriptor
    loading?: boolean
  } = {},
) {
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  onTestFinished(() => runtime.dispose())
  const wrapper = mount(SymbolSelector, {
    props: {
      symbol: options.symbol ?? BTC.symbol,
      symbols: options.symbols ?? [BTC],
      selectedItem: options.selectedItem ?? BTC,
      variant: options.variant ?? 'chip',
      loading: options.loading ?? false,
    },
    global: {
      provide: {
        [MARKET_DATA_CONTEXT_KEY]: market,
        [NAVIGATION_SERVICE]: runtime.service,
      },
      stubs: { BaseTooltip: BaseTooltipStub, SymbolSearchDialog: SymbolSearchDialogStub },
    },
  })
  return { wrapper, history }
}

it('keeps the compact chip with its tooltip by default', () => {
  const { wrapper } = mountSelector()

  expect(wrapper.find('.symbol-chip').exists()).toBe(true)
  expect(wrapper.find('.tooltip-stub').exists()).toBe(true)
  expect(wrapper.find('.selection-field').exists()).toBe(false)
  expect(wrapper.text()).toContain('BTCUSDT - Bitcoin')
})

it('renders the current value as a full-width field without a tooltip', () => {
  const { wrapper } = mountSelector({ variant: 'field' })

  expect(wrapper.find('.selection-field').exists()).toBe(true)
  expect(wrapper.find('.tooltip-stub').exists()).toBe(false)
  expect(wrapper.find('.symbol-chip').exists()).toBe(false)
  expect(wrapper.text()).toContain('BTCUSDT - Bitcoin')
})

it('shows the field placeholder when there is no symbol', () => {
  const { wrapper } = mountSelector({ variant: 'field', symbol: '', symbols: [] })

  const field = wrapper.get('.selection-field')
  expect(field.text()).toContain('选择品种')
  expect(field.classes()).toContain('is-empty')
})

it('opens the dedicated search dialog through history and manages sources from its action slot', async () => {
  const { wrapper, history } = mountSelector({ variant: 'field', loading: true })
  expect(wrapper.find('.symbol-selector__spinner').exists()).toBe(true)

  await wrapper.get('.selection-field').trigger('click')
  const dialog = wrapper.getComponent(SymbolSearchDialogStub)
  expect(dialog.props('open')).toBe(true)
  expect(dialog.props('activeCategory')).toBe('all')
  expect(dialog.props('query')).toBe('')

  await wrapper.get('.source-button').trigger('click')
  expect(wrapper.emitted('manageSources')).toHaveLength(1)
  await history.settle()
  expect(dialog.props('open')).toBe(false)
})
