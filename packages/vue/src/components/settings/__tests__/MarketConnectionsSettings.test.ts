/**
 * 数据源设置页：概览卡片、搜索、二级详情导航与连接/Provider 配置动作。
 */
import { ERROR_CODES, KLineChartError } from '@363045841yyt/klinechart-core'
import type {
  ConnectorNetworkClient,
  ConnectorNetworkConfig,
  MarketDataProvider,
} from '@363045841yyt/klinechart-core/market-data'
import { MarketDataContext } from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { describe, expect, it, vi } from 'vitest'
import MarketConnectionsSettings from '../impl/MarketConnectionsSettings.vue'

const DIRECT: ConnectorNetworkConfig = { mode: 'direct' }

/** 为每个连接返回直连配置的控制面替身。 */
function networkClient(): ConnectorNetworkClient {
  return {
    read: async () => DIRECT,
    save: async () => undefined,
    test: async () => ({ status: 'ok', latencyMs: 1 }),
  }
}

/** 创建带控制面客户端的测试上下文。 */
function createContext(network: ConnectorNetworkClient = networkClient()): MarketDataContext {
  return new MarketDataContext(undefined, { connectorNetwork: network })
}

/** 注册给定数据源。 */
function register(
  context: MarketDataContext,
  source: {
    id: string
    displayName: string
    connectionId?: string
    defaultBaseUrl?: string
  },
  config: { enabled?: boolean; searchEnabled?: boolean; baseUrl?: string } = {},
  probe: MarketDataProvider['probe'] = async () => ({ status: 'online', checkedAt: 1 }),
) {
  context.registry.register(
    {
      source,
      catalog: { search: async () => [] },
      probe,
    },
    config,
  )
}

/** 挂载数据源设置页并等待初始刷新完成。 */
async function mountPage(context: MarketDataContext, slots = {}) {
  const wrapper = mount(MarketConnectionsSettings, {
    slots,
    global: {
      provide: { [MARKET_DATA_CONTEXT_KEY]: context },
    },
  })
  await flushPromises()
  return wrapper
}

/** 按标题查找概览卡片。 */
function cardByTitle(wrapper: VueWrapper, title: string) {
  const card = wrapper
    .findAll('.market-connection-card')
    .find((item) => item.get('.base-overview-card__title').text() === title)
  if (!card) throw new Error(`Missing connection card: ${title}`)
  return card
}

/** 点击概览卡片进入对应连接详情。 */
async function openCard(wrapper: VueWrapper, title: string): Promise<void> {
  await cardByTitle(wrapper, title).trigger('click')
  await flushPromises()
}

/** 读取概览搜索输入框。 */
function searchInput(wrapper: VueWrapper) {
  return wrapper.get('.market-connections-overview .search-field__input')
}

describe('MarketConnectionsSettings', () => {
  it('shows connection cards in overview and filters them by provider text', async () => {
    const context = createContext()
    register(context, { id: 'solo', displayName: 'GOTDX' })
    register(context, { id: 'bao', displayName: 'BaoStock', connectionId: 'multi' })
    register(context, { id: 'tv', displayName: 'TradingView', connectionId: 'multi' })
    const wrapper = await mountPage(context)

    expect(wrapper.find('.connection-detail').exists()).toBe(false)
    expect(wrapper.findAll('.market-connection-card')).toHaveLength(2)
    expect(cardByTitle(wrapper, 'GOTDX').get('.settings-overview-count').text()).toBe('1')
    expect(
      cardByTitle(wrapper, 'BaoStock / TradingView').get('.settings-overview-count').text(),
    ).toBe('2')

    await searchInput(wrapper).setValue('bao')
    expect(wrapper.findAll('.market-connection-card').map((card) => card.text())).toHaveLength(1)
    expect(cardByTitle(wrapper, 'BaoStock / TradingView').exists()).toBe(true)

    await searchInput(wrapper).setValue('missing')
    expect(wrapper.findAll('.market-connection-card')).toHaveLength(0)
    expect(wrapper.get('[role="status"]').text()).toBe('没有匹配的数据源')

    await searchInput(wrapper).setValue('')
    expect(wrapper.findAll('.market-connection-card')).toHaveLength(2)
    wrapper.unmount()
    context.dispose()
  })

  it('renders empty state and host management slot only when configured', async () => {
    const withSlotContext = createContext()
    const withSlot = await mountPage(withSlotContext, {
      'source-management': '<button>连接外部数据源</button>',
    })
    expect(withSlot.get('[role="status"]').text()).toBe('暂无可用数据源')
    expect(withSlot.get('.market-connections-overview .search-field').text()).toContain(
      '连接外部数据源',
    )
    withSlot.unmount()
    withSlotContext.dispose()

    const plainContext = createContext()
    const plain = await mountPage(plainContext)
    expect(plain.find('.market-connections-overview .search-field').text()).not.toContain(
      '连接外部数据源',
    )
    plain.unmount()
    plainContext.dispose()
  })

  it.each([true, false])(
    'opens single-provider detail and toggles routing/search from enabled=%s',
    async (enabled) => {
      const context = createContext()
      register(
        context,
        { id: 'source', displayName: 'GOTDX' },
        { enabled, searchEnabled: !enabled },
      )
      const wrapper = await mountPage(context)
      await openCard(wrapper, 'GOTDX')

      expect(wrapper.get('.settings-detail-header__title').text()).toBe('GOTDX')
      expect(wrapper.findAll('.connection-detail .settings-list__items > li')).toHaveLength(1)
      const toggle = wrapper.get('.connection-detail input[type="checkbox"]')
      for (const nextEnabled of [!enabled, enabled]) {
        await toggle.setValue(nextEnabled)
        expect(context.registry.getConfig('source')).toMatchObject({
          enabled: nextEnabled,
          searchEnabled: nextEnabled,
        })
        expect(context.registry.getEnabled().map((provider) => provider.source.id)).toEqual(
          nextEnabled ? ['source'] : [],
        )
        expect(
          context.registry.getSearchableByPriority().map((provider) => provider.source.id),
        ).toEqual(nextEnabled ? ['source'] : [])
      }

      await wrapper.get('button[aria-label="返回数据源列表"]').trigger('click')
      expect(wrapper.find('.market-connections-overview').exists()).toBe(true)
      wrapper.unmount()
      context.dispose()
    },
  )

  it('opens multi-provider detail, toggles member providers and preserves search on back', async () => {
    const context = createContext()
    register(context, { id: 'bao', displayName: 'BaoStock', connectionId: 'multi' })
    register(context, { id: 'tv', displayName: 'TradingView', connectionId: 'multi' })
    register(context, { id: 'solo', displayName: 'GOTDX' })
    const wrapper = await mountPage(context)
    await searchInput(wrapper).setValue('Bao')
    await openCard(wrapper, 'BaoStock / TradingView')

    const rows = wrapper.findAll('.connection-detail .settings-list__items > li')
    expect(rows).toHaveLength(2)
    expect(rows.map((row) => row.text())).toEqual([
      expect.stringContaining('BaoStock'),
      expect.stringContaining('TradingView'),
    ])
    await rows[0]?.get('input[type="checkbox"]').setValue(false)
    expect(context.registry.getConfig('bao')).toMatchObject({
      enabled: false,
      searchEnabled: false,
    })
    expect(context.registry.getConfig('tv')).toMatchObject({ enabled: true })

    await wrapper.get('button[aria-label="返回数据源列表"]').trigger('click')
    expect((searchInput(wrapper).element as HTMLInputElement).value).toBe('Bao')
    expect(wrapper.findAll('.market-connection-card')).toHaveLength(1)
    wrapper.unmount()
    context.dispose()
  })

  it('commits connection address on change and keeps rejected input until a valid change', async () => {
    const context = createContext()
    for (const id of ['one', 'two']) {
      register(context, {
        id,
        displayName: id,
        connectionId: 'multi',
        defaultBaseUrl: 'http://localhost:8000',
      })
    }
    const wrapper = await mountPage(context)
    await openCard(wrapper, 'one / two')
    expect(wrapper.findAll('input[type="url"]')).toHaveLength(1)
    expect(wrapper.findAll('button').some((button) => button.text() === '应用')).toBe(false)

    const input = wrapper.get('input[type="url"]')
    const element = input.element
    if (!(element instanceof HTMLInputElement)) throw new Error('Expected a URL input')

    element.value = 'http://'
    await input.trigger('change')
    await flushPromises()
    expect(context.registry.getConfig('one').baseUrl).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('complete HTTP(S) connection URL')
    expect(element.value).toBe('http://')

    element.value = 'http://localhost:9000'
    await input.trigger('input')
    expect(context.registry.getConfig('one').baseUrl).toBeUndefined()
    await input.trigger('change')
    await flushPromises()
    expect(context.registry.getConfig('one').baseUrl).toBe('http://localhost:9000')
    expect(context.registry.getConfig('two').baseUrl).toBe('http://localhost:9000')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
    context.dispose()
  })

  it.each([
    [
      'probe without capabilities',
      async () => ({ status: 'online' as const, checkedAt: 1 }),
      ['搜索', '实时'],
    ],
    [
      'probe with timeShare observation',
      async () => ({
        status: 'online' as const,
        checkedAt: 1,
        observedCapabilities: { instrumentTypes: ['stock' as const], timeShare: true },
      }),
      ['搜索', '实时', '分时'],
    ],
  ])(
    'derives capability chips from source view for %s',
    async (_label, probe, expected) => {
      const context = createContext()
      context.registry.register({
        source: { id: 'gotdx', displayName: 'GOTDX', defaultBaseUrl: 'http://127.0.0.1:8080' },
        probe,
        catalog: { search: async () => [] },
        streams: { bars: () => ({ open() {}, close() {} }) },
      })
      const wrapper = await mountPage(context)
      await openCard(wrapper, 'GOTDX')
      expect(
        wrapper
          .findAll('.provider-capabilities .base-chip__label')
          .map((chip) => chip.text()),
      ).toEqual(expected)
      wrapper.unmount()
      context.dispose()
    },
  )

  it('returns to overview when the selected connection is unregistered', async () => {
    const context = createContext()
    register(context, { id: 'solo', displayName: 'GOTDX' })
    const wrapper = await mountPage(context)
    await openCard(wrapper, 'GOTDX')
    expect(wrapper.find('.connection-detail').exists()).toBe(true)

    context.registry.unregister('solo')
    await flushPromises()
    expect(wrapper.find('.connection-detail').exists()).toBe(false)
    expect(wrapper.find('.market-connections-overview').exists()).toBe(true)
    expect(wrapper.get('[role="status"]').text()).toBe('暂无可用数据源')
    wrapper.unmount()
    context.dispose()
  })

  it.each([
    ['online probe', async () => ({ status: 'online' as const, checkedAt: 1 })],
    [
      'probe failure',
      async () => {
        throw new KLineChartError(ERROR_CODES.CONNECTOR_UNREACHABLE, 'Failed to fetch')
      },
    ],
  ])('renders proxy block in detail regardless of %s', async (_label, probe) => {
    const read = vi.fn(async (): Promise<ConnectorNetworkConfig> => DIRECT)
    const context = createContext({
      read,
      save: async () => undefined,
      test: async () => ({ status: 'ok', latencyMs: 1 }),
    })
    register(
      context,
      {
        id: 'source',
        displayName: '源',
        connectionId: 'conn',
        defaultBaseUrl: 'http://127.0.0.1:8091',
      },
      {},
      probe,
    )
    const wrapper = await mountPage(context)
    expect(read).not.toHaveBeenCalled()
    await openCard(wrapper, '源')

    expect(read).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[aria-label$="代理模式"]').exists()).toBe(true)
    wrapper.unmount()
    context.dispose()
  })
})
