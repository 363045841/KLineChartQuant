/** 验证 SymbolAvatar 的渐进式图片揭示、多级矢量回退、目录注入更新与确定性本地 DiceBear Glass 兜底。 */
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { resolveDicebearGlassDataUri } from '../impl/dicebearGlassFallback.js'
import {
  createSymbolLogoDirectory,
  SYMBOL_LOGO_DIRECTORY_KEY,
} from '../impl/symbolLogoDirectory.js'
import SymbolAvatar from '../SymbolAvatar.vue'

describe('SymbolAvatar', () => {
  it('keeps local DiceBear Glass fallback visible until @load fires and returns to Glass fallback when all CDN candidates fail', async () => {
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
    expect(wrapper.get('img.symbol-avatar__fallback').attributes('src')).toBe(
      resolveDicebearGlassDataUri(symbol),
    )

    await firstImg.trigger('error')
    const secondImg = wrapper.get('img.symbol-avatar__img')
    expect(secondImg.attributes('src')).toBe(
      'https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/svg/color/btc.svg',
    )
    expect(secondImg.classes()).not.toContain('symbol-avatar__img--tv18')

    await secondImg.trigger('load')
    expect(wrapper.classes()).toContain('symbol-avatar--image')
    expect(wrapper.find('img.symbol-avatar__fallback').exists()).toBe(false)

    await secondImg.trigger('error')
    expect(wrapper.find('img.symbol-avatar__img').exists()).toBe(false)
    expect(wrapper.classes()).not.toContain('symbol-avatar--image')
    expect(wrapper.get('img.symbol-avatar__fallback').attributes('src')).toBe(
      resolveDicebearGlassDataUri(symbol),
    )
    expect(wrapper.text()).toBe('')
  })

  it('upgrades local DiceBear Glass fallback to TradingView vector SVG once directory resolves and image loads', async () => {
    const directory = createSymbolLogoDirectory({
      fetchImpl: async () =>
        new Response(JSON.stringify({ data: [{ s: 'SSE:600519', d: ['moutai'] }] }), {
          status: 200,
        }),
    })
    const symbol = {
      symbol: '600519',
      name: '贵州茅台',
      exchange: 'SH',
      sessionId: 'CN',
      instrumentType: 'stock',
    }

    const wrapper = mount(SymbolAvatar, {
      props: { symbol },
      global: {
        provide: { [SYMBOL_LOGO_DIRECTORY_KEY]: directory },
      },
    })

    expect(wrapper.get('img.symbol-avatar__fallback').attributes('src')).toBe(
      resolveDicebearGlassDataUri(symbol),
    )
    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()

    const img = wrapper.get('img.symbol-avatar__img')
    expect(img.attributes('src')).toBe('https://s3-symbol-logo.tradingview.com/moutai.svg')
    expect(wrapper.find('img.symbol-avatar__fallback').exists()).toBe(true)

    await img.trigger('load')
    expect(wrapper.classes()).toContain('symbol-avatar--image')
    expect(wrapper.find('img.symbol-avatar__fallback').exists()).toBe(false)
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
        sessionId: 'CN',
        instrumentType: 'stock',
      },
    },
  ])('renders deterministic local DiceBear Glass SVG data URI for $label', async ({ symbol }) => {
    const directory = createSymbolLogoDirectory({
      fetchImpl: async () => new Response(JSON.stringify({ data: [] }), { status: 200 }),
    })

    const wrapper = mount(SymbolAvatar, {
      props: { symbol },
      global: { provide: { [SYMBOL_LOGO_DIRECTORY_KEY]: directory } },
    })

    await new Promise((resolve) => setTimeout(resolve, 0))
    await wrapper.vm.$nextTick()

    expect(wrapper.find('img.symbol-avatar__img').exists()).toBe(false)
    const fallbackSrc = wrapper.get('img.symbol-avatar__fallback').attributes('src') ?? ''
    expect(fallbackSrc.startsWith('data:image/svg+xml;utf8,')).toBe(true)
    expect(fallbackSrc).toBe(resolveDicebearGlassDataUri(symbol))
    expect(wrapper.classes()).not.toContain('symbol-avatar--image')
    expect(wrapper.text()).toBe('')
  })
})
