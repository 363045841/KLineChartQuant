/** 验证 SymbolAvatar 的渐进式图片揭示、多级矢量回退、目录注入更新与主分支首字圆形兜底。 */
import { mount, type VueWrapper } from '@vue/test-utils'
import {
  symbolInitial,
  symbolPaletteIndex,
} from '@vue-src/composables/watchlist/watchlistAvatar.js'
import { describe, expect, it } from 'vitest'
import {
  createSymbolLogoDirectory,
  SYMBOL_LOGO_DIRECTORY_KEY,
} from '../impl/symbolLogoDirectory.js'
import SymbolAvatar from '../SymbolAvatar.vue'
import type { SymbolLogoInput } from '../types.js'

/** 兜底标识必须是主分支方案：代码首字符 + 稳定散列到指标色板的圆形标识。 */
function expectInitialFallback(wrapper: VueWrapper, symbol: SymbolLogoInput): void {
  const fallback = wrapper.get('.symbol-avatar__fallback')
  expect(fallback.text().trim()).toBe(symbolInitial(symbol.symbol))
  expect(fallback.attributes('style')).toContain(
    `--klc-color-palette-i${symbolPaletteIndex(symbol.symbol)}`,
  )
}

describe('SymbolAvatar', () => {
  it('keeps the initial-letter fallback visible until @load fires and restores it when all CDN candidates fail', async () => {
    const symbol = {
      symbol: 'BTCUSDT',
      name: 'BTC / USDT',
      exchange: 'BINANCE',
      instrumentType: 'crypto',
    }
    const wrapper = mount(SymbolAvatar, { props: { symbol } })

    const firstImg = wrapper.get('img.symbol-avatar__img')
    expect(firstImg.attributes('src')).toBe(
      'https://s3-symbol-logo.tradingview.com/crypto/XTVCBTC.svg',
    )
    expect(firstImg.classes()).toContain('symbol-avatar__img--tv18')
    expect(firstImg.classes()).toContain('symbol-avatar__img--pending')
    expectInitialFallback(wrapper, symbol)

    await firstImg.trigger('error')
    const secondImg = wrapper.get('img.symbol-avatar__img')
    expect(secondImg.attributes('src')).toBe(
      'https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/svg/color/btc.svg',
    )
    expect(secondImg.classes()).not.toContain('symbol-avatar__img--tv18')

    await secondImg.trigger('load')
    expect(wrapper.classes()).toContain('symbol-avatar--image')
    expect(wrapper.find('.symbol-avatar__fallback').exists()).toBe(false)

    await secondImg.trigger('error')
    expect(wrapper.find('img.symbol-avatar__img').exists()).toBe(false)
    expect(wrapper.classes()).not.toContain('symbol-avatar--image')
    expectInitialFallback(wrapper, symbol)
  })

  it('upgrades the initial-letter fallback to TradingView vector SVG once directory resolves and image loads', async () => {
    const directory = createSymbolLogoDirectory({
      fetchImpl: async () =>
        new Response(JSON.stringify({ data: [{ s: 'SSE:600519', d: ['moutai'] }] }), {
          status: 200,
        }),
      resolveScannerBase: () => 'https://connector.test/logos',
    })
    const symbol = {
      symbol: '600519',
      name: '贵州茅台',
      exchange: 'SH',
      marketModelId: 'CN',
      instrumentType: 'stock',
    }

    const wrapper = mount(SymbolAvatar, {
      props: { symbol },
      global: {
        provide: { [SYMBOL_LOGO_DIRECTORY_KEY]: directory },
      },
    })

    expectInitialFallback(wrapper, symbol)
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()

    const img = wrapper.get('img.symbol-avatar__img')
    expect(img.attributes('src')).toBe('https://s3-symbol-logo.tradingview.com/moutai.svg')
    expect(wrapper.find('.symbol-avatar__fallback').exists()).toBe(true)

    await img.trigger('load')
    expect(wrapper.classes()).toContain('symbol-avatar--image')
    expect(wrapper.find('.symbol-avatar__fallback').exists()).toBe(false)
  })

  it.each([
    {
      label: 'built-in MOCK instrument without external network requests',
      symbol: {
        symbol: 'MOCK',
        name: 'Mock infinite daily bars',
        source: 'mock',
        exchange: 'MOCK',
      },
    },
    {
      label: 'unbranded A-share instrument when directory returns null',
      symbol: {
        symbol: '688999',
        name: '华芯智造',
        exchange: 'SH',
        marketModelId: 'CN',
        instrumentType: 'stock',
      },
    },
  ])('renders the initial-letter fallback for $label', async ({ symbol }) => {
    const directory = createSymbolLogoDirectory({
      fetchImpl: async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
      resolveScannerBase: () => 'https://connector.test/logos',
    })

    const wrapper = mount(SymbolAvatar, {
      props: { symbol },
      global: { provide: { [SYMBOL_LOGO_DIRECTORY_KEY]: directory } },
    })

    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()

    expect(wrapper.find('img.symbol-avatar__img').exists()).toBe(false)
    expectInitialFallback(wrapper, symbol)
    expect(wrapper.classes()).not.toContain('symbol-avatar--image')
  })
})
