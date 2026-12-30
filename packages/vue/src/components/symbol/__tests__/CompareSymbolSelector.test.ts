/** 对比商品选择器：复用专用商品搜索弹窗并保留已选商品与移除操作。 */
import type { InstrumentDescriptor } from '@363045841yyt/klinechart-core/market-data'
import { createMarketDataHost } from '@363045841yyt/klinechart-core/market-data'
import CompareSymbolSelector from '@vue-src/components/symbol/CompareSymbolSelector.vue'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { NAVIGATION_SERVICE } from '@vue-src/features/navigation/index.js'
import { createMemoryNavigationHistory } from '@vue-src/features/navigation/__tests__/memoryHistory.js'
import { createNavigationService } from '@vue-src/features/navigation/impl/createNavigationService.js'
import { mount } from '@vue/test-utils'
import { expect, it, onTestFinished } from 'vitest'
import { symbolIdentityKey } from '@vue-src/composables/symbol/useSymbolSearch.js'

const BTC: InstrumentDescriptor = {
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

const BaseTooltipStub = {
  inheritAttrs: false,
  template: '<span class="tooltip-stub"><slot /></span>',
}

/** 渲染弹窗插槽并暴露 props，验证对比选择器复用同一搜索弹窗。 */
const SymbolSearchDialogStub = {
  name: 'SymbolSearchDialog',
  props: ['open', 'results', 'selectedKeys', 'activeCategory'],
  template:
    '<div v-if="open" class="search-dialog-stub"><slot name="actions" /><slot name="before-results" /></div>',
}

it('opens the shared search dialog and removes selected comparison symbols', async () => {
  const market = createMarketDataHost()
  onTestFinished(() => market.dispose())
  const history = createMemoryNavigationHistory()
  const runtime = createNavigationService(history.port)
  onTestFinished(() => runtime.dispose())

  const wrapper = mount(CompareSymbolSelector, {
    props: {
      symbols: [BTC],
      selected: [symbolIdentityKey(BTC)],
      selectedItems: [BTC],
    },
    global: {
      provide: {
        [MARKET_DATA_CONTEXT_KEY]: market,
        [NAVIGATION_SERVICE]: runtime.service,
      },
      stubs: { BaseTooltip: BaseTooltipStub, SymbolSearchDialog: SymbolSearchDialogStub },
    },
  })

  await wrapper.get('.compare-chip').trigger('click')
  const dialog = wrapper.getComponent(SymbolSearchDialogStub)
  expect(dialog.props('open')).toBe(true)
  expect(dialog.props('activeCategory')).toBe('all')
  expect(wrapper.get('.compare-selected__code').text()).toBe('BTCUSDT')

  await wrapper.get('.compare-selected__remove').trigger('click')
  expect(wrapper.emitted('remove')).toEqual([[symbolIdentityKey(BTC)]])

  await wrapper.get('.source-button').trigger('click')
  expect(wrapper.emitted('manageSources')).toHaveLength(1)
})
