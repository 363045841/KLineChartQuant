/**
 * 数据源管理：连接地址提交、Provider 策略切换与折叠式代理编辑入口。
 */
import { ERROR_CODES, KLineChartError } from '@363045841yyt/klinechart-core'
import { MarketDataContext } from '@363045841yyt/klinechart-core/market-data'
import type {
  ConnectorNetworkClient,
  ConnectorNetworkConfig,
  MarketDataProvider,
} from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import MarketConnectionsSettings from '../impl/MarketConnectionsSettings.vue'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { describe, expect, it, vi } from 'vitest'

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

/** 挂载行情连接页并等待初始刷新完成。 */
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

describe('MarketConnectionsSettings', () => {
  it.each([true, false])('toggles routing and search from enabled=%s', async (enabled) => {
    const context = createContext()
    register(
      context,
      { id: 'source', displayName: '数据源' },
      { enabled, searchEnabled: !enabled },
    )
    const wrapper = await mountPage(context)
    const toggle = wrapper.get('input[type="checkbox"]')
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
    wrapper.unmount()
    context.dispose()
  })

  it('uses the provider as the single-connection heading and lists shared providers under their subsection', async () => {
    const context = createContext()
    register(context, { id: 'solo', displayName: 'GOTDX' })
    register(context, { id: 'bao', displayName: 'BaoStock', connectionId: 'shared' })
    register(context, { id: 'tv', displayName: 'TradingView', connectionId: 'shared' })
    const wrapper = await mountPage(context)
    const sections = wrapper.findAll('section[aria-labelledby]')
    expect(sections).toHaveLength(2)

    expect(sections[0].get('h3').text()).toBe('GOTDX')
    expect(sections[0].text().match(/GOTDX/g)).toHaveLength(1)
    expect(sections[0].findAll('input[type="checkbox"]')).toHaveLength(1)
    expect(sections[0].findAll('.market-provider')).toHaveLength(0)

    expect(sections[1].get('h3').text()).toBe('BaoStock / TradingView')
    expect(sections[1].findAll('h4').map((heading) => heading.text())).toEqual(['数据源'])
    expect(sections[1].findAll('.market-provider')).toHaveLength(2)
    wrapper.unmount()
    context.dispose()
  })

  it('shows the empty state and host slot only when configured', async () => {
    const empty = createContext()
    const withSlot = await mountPage(empty, {
      'source-management': '<button>连接外部数据源</button>',
    })
    expect(withSlot.get('[role="status"]').text()).toContain('暂无可用数据源')
    expect(withSlot.get('.market-connections__toolbar').text()).toContain('连接外部数据源')
    withSlot.unmount()
    empty.dispose()

    const withoutSlot = createContext()
    const plain = await mountPage(withoutSlot)
    expect(plain.find('.market-connections__toolbar').text()).not.toContain('连接外部数据源')
    plain.unmount()
    withoutSlot.dispose()
  })

  it('commits a shared address on change without an apply action', async () => {
    const context = createContext()
    for (const id of ['one', 'two']) {
      register(context, {
        id,
        displayName: id,
        connectionId: 'shared',
        defaultBaseUrl: 'http://localhost:8000',
      })
    }
    const wrapper = await mountPage(context)
    expect(wrapper.findAll('input[type="url"]')).toHaveLength(1)
    expect(wrapper.findAll('button').some((button) => button.text() === '应用')).toBe(false)

    const input = wrapper.get('input[type="url"]')
    const element = input.element
    if (!(element instanceof HTMLInputElement)) throw new Error('Expected a URL input')
    element.value = 'http://localhost:9000'
    await input.trigger('input')
    expect(context.registry.getConfig('one').baseUrl).toBeUndefined()
    await input.trigger('change')
    await flushPromises()
    expect(context.registry.getConfig('two').baseUrl).toBe('http://localhost:9000')
    wrapper.unmount()
    context.dispose()
  })

  it('keeps a rejected address input visible until a valid change commits', async () => {
    const context = createContext()
    register(context, {
      id: 'source',
      displayName: 'Source',
      connectionId: 'conn',
      defaultBaseUrl: 'http://localhost:8000',
    })
    const wrapper = await mountPage(context)
    const input = wrapper.get('input[type="url"]')
    const element = input.element
    if (!(element instanceof HTMLInputElement)) throw new Error('Expected a URL input')

    element.value = 'http://'
    await input.trigger('change')
    await flushPromises()
    expect(context.registry.getConfig('source').baseUrl).toBeUndefined()
    expect(wrapper.get('[role="alert"]').text()).toContain('complete HTTP(S) connection URL')
    expect(element.value).toBe('http://')

    element.value = 'http://localhost:9200'
    await input.trigger('change')
    await flushPromises()
    expect(context.registry.getConfig('source').baseUrl).toBe('http://localhost:9200')
    expect(wrapper.find('[role="alert"]').exists()).toBe(false)
    wrapper.unmount()
    context.dispose()
  })

  it('renders one collapsed proxy panel per connection with an endpoint and reads lazily', async () => {
    const read = vi.fn(async (): Promise<ConnectorNetworkConfig> => DIRECT)
    const context = createContext({
      read,
      save: async () => undefined,
      test: async () => ({ status: 'ok', latencyMs: 1 }),
    })
    for (const [id, port] of [
      ['one', 8091],
      ['two', 8092],
    ] as const) {
      register(context, {
        id,
        displayName: id,
        connectionId: id,
        defaultBaseUrl: `http://127.0.0.1:${port}`,
      })
    }
    register(context, { id: 'mock', displayName: 'Mock' })
    const wrapper = await mountPage(context)
    expect(wrapper.findAll('.source-network')).toHaveLength(2)
    expect(wrapper.findAll('.source-network__content')).toHaveLength(0)
    expect(read).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('Mock')

    await wrapper.get('button[aria-expanded]').trigger('click')
    await flushPromises()
    expect(read).toHaveBeenCalledTimes(1)
    expect(read).toHaveBeenCalledWith('http://127.0.0.1:8091', undefined)
    expect(wrapper.findAll('.source-network__content')).toHaveLength(1)
    wrapper.unmount()
    context.dispose()
  })

  it('keeps the proxy entry independent of provider probe failures', async () => {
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
      async () => {
        throw new KLineChartError(ERROR_CODES.CONNECTOR_UNREACHABLE, 'Failed to fetch')
      },
    )
    const wrapper = await mountPage(context)
    expect(wrapper.find('section[aria-label$="网络代理"]').exists()).toBe(true)
    expect(read).not.toHaveBeenCalled()
    await wrapper.get('button[aria-expanded]').trigger('click')
    await flushPromises()
    expect(read).toHaveBeenCalledTimes(1)
    expect(wrapper.find('[data-network-mode]').exists()).toBe(true)
    wrapper.unmount()
    context.dispose()
  })
})
