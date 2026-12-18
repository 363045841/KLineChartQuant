/**
 * 数据源管理：连接地址提交、Provider 策略切换与每个连接的代理编辑入口。
 */
import { MarketDataContext } from '@363045841yyt/klinechart-core/market-data'
import type {
  ConnectorNetworkClient,
  ConnectorNetworkConfig,
} from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount } from '@vue/test-utils'
import MarketDataManagementDialog from '@vue-src/components/market/MarketDataManagementDialog.vue'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { describe, expect, it } from 'vitest'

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
function createContext(): MarketDataContext {
  return new MarketDataContext(undefined, { connectorNetwork: networkClient() })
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
) {
  context.registry.register(
    {
      source,
      catalog: { search: async () => [] },
      probe: async () => ({ status: 'online', checkedAt: 1 }),
    },
    config,
  )
}

/** 挂载管理对话框并等待控制面加载完成。 */
async function mountDialog(context: MarketDataContext, slots = {}) {
  const wrapper = mount(MarketDataManagementDialog, {
    props: { show: true },
    slots,
    global: {
      provide: { [MARKET_DATA_CONTEXT_KEY]: context },
      stubs: { BaseModal: { template: '<section><slot /></section>' } },
    },
  })
  await flushPromises()
  return wrapper
}

describe('MarketDataManagementDialog', () => {
  it.each([true, false])('toggles routing and search from enabled=%s', async (enabled) => {
    const context = createContext()
    register(
      context,
      { id: 'source', displayName: '数据源' },
      { enabled, searchEnabled: !enabled },
    )
    const wrapper = await mountDialog(context)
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

  it('shows the empty state and host slot only when configured', async () => {
    const empty = createContext()
    const withSlot = await mountDialog(empty, {
      'source-management': '<button>连接外部数据源</button>',
    })
    expect(withSlot.get('[role="status"]').text()).toContain('暂无可用数据源')
    expect(withSlot.get('.source-host').text()).toContain('连接外部数据源')
    withSlot.unmount()
    empty.dispose()

    const withoutSlot = createContext()
    const plain = await mountDialog(withoutSlot)
    expect(plain.find('.source-host').exists()).toBe(false)
    plain.unmount()
    withoutSlot.dispose()
  })

  it('applies a shared address only after submit', async () => {
    const context = createContext()
    for (const id of ['one', 'two']) {
      register(context, {
        id,
        displayName: id,
        connectionId: 'shared',
        defaultBaseUrl: 'http://localhost:8000',
      })
    }
    const wrapper = await mountDialog(context)
    expect(wrapper.findAll('input[type="url"]')).toHaveLength(1)
    const input = wrapper.get('input[type="url"]')
    await input.setValue('http://localhost:9000')
    expect(context.registry.getConfig('one').baseUrl).toBeUndefined()
    const apply = wrapper.findAll('button').find((button) => button.text() === '应用')
    expect(apply).toBeDefined()
    await apply?.trigger('click')
    await flushPromises()
    expect(context.registry.getConfig('two').baseUrl).toBe('http://localhost:9000')
    wrapper.unmount()
    context.dispose()
  })

  it('renders one proxy editor per connection with an endpoint', async () => {
    const context = createContext()
    for (const id of ['one', 'two']) {
      register(context, {
        id,
        displayName: id,
        connectionId: id,
        defaultBaseUrl: 'http://127.0.0.1:8091',
      })
    }
    register(context, { id: 'mock', displayName: 'Mock' })
    const wrapper = await mountDialog(context)
    expect(wrapper.findAll('.source-network')).toHaveLength(2)
    expect(wrapper.findAll('.source-network__modes')).toHaveLength(2)
    expect(wrapper.text()).toContain('Mock')
    wrapper.unmount()
    context.dispose()
  })
})
