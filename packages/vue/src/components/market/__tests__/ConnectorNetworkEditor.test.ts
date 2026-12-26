/**
 * Connector 网络代理表单块：进入即加载、草稿编辑、测试保存与失败状态恢复。
 */
import { ERROR_CODES, KLineChartError } from '@363045841yyt/klinechart-core'
import {
  type ConnectorNetworkClient,
  type ConnectorNetworkConfig,
  type ConnectorNetworkTestResult,
  MarketDataContext,
} from '@363045841yyt/klinechart-core/market-data'
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ConnectorNetworkEditor from '@vue-src/components/market/ConnectorNetworkEditor.vue'
import { MARKET_DATA_CONTEXT_KEY } from '@vue-src/composables/market/useMarketDataContext.js'
import { describe, expect, it, vi } from 'vitest'

const CONNECTION_ID = 'conn'

/** 读取输入框当前值；非输入控件返回空串。 */
function inputValue(wrapper: VueWrapper, selector: string): string {
  const element = wrapper.get(selector).element
  return element instanceof HTMLInputElement ? element.value : ''
}

/** 打开协议 DropMenu 并选择指定选项。 */
async function selectScheme(wrapper: VueWrapper, label: string): Promise<void> {
  await wrapper.get('button[aria-label$="代理协议"]').trigger('click')
  await flushPromises()
  const item = Array.from(
    document.querySelectorAll<HTMLButtonElement>('button[role^="menuitem"]'),
  ).find((button) => button.textContent?.trim().startsWith(label))
  expect(item).toBeDefined()
  item?.click()
  await flushPromises()
}

const MODE_LABELS: Readonly<Record<string, string>> = {
  direct: '直连',
  environment: '环境变量',
  manual: '代理服务器',
}

/** 按模式 id 找到分段控件中的对应按钮。 */
function modeButton(wrapper: VueWrapper, mode: string) {
  return wrapper
    .findAll('[aria-label$="代理模式"] button')
    .find((button) => button.text() === MODE_LABELS[mode])
}

/** 返回当前选中的代理模式；无选中项返回空串。 */
function activeMode(wrapper: VueWrapper): string {
  const active = wrapper
    .findAll('[aria-label$="代理模式"] button')
    .find((button) => button.attributes('aria-pressed') === 'true')
  return Object.entries(MODE_LABELS).find(([, label]) => label === active?.text())?.[0] ?? ''
}

/** 按按钮文案查找按钮。 */
function buttonByText(wrapper: VueWrapper, text: string) {
  return wrapper.findAll('button').find((item) => item.text() === text)
}

/** 创建并注册一个有控制面替身的上下文。 */
function setup(network: ConnectorNetworkClient) {
  const context = new MarketDataContext(undefined, { connectorNetwork: network })
  context.registry.register({
    source: {
      id: 'source',
      displayName: 'Source',
      connectionId: CONNECTION_ID,
      defaultBaseUrl: 'http://127.0.0.1:8091',
    },
    probe: async () => ({ status: 'online', checkedAt: 1 }),
  })
  const refresh = vi.spyOn(context.health, 'refresh')
  const wrapper = mount(ConnectorNetworkEditor, {
    props: { connectionId: CONNECTION_ID, connectionTitle: 'Binance' },
    global: { provide: { [MARKET_DATA_CONTEXT_KEY]: context } },
  })
  return { context, wrapper, refresh }
}

/** 可编程控制面替身。 */
function networkClient(overrides: Partial<ConnectorNetworkClient> = {}): ConnectorNetworkClient {
  return {
    read: vi.fn(async (): Promise<ConnectorNetworkConfig> => ({ mode: 'direct' })),
    save: vi.fn(async () => undefined),
    test: vi.fn(async (): Promise<ConnectorNetworkTestResult> => ({ status: 'ok', latencyMs: 12 })),
    ...overrides,
  }
}

describe('ConnectorNetworkEditor', () => {
  it('loads on mount without a loading prompt', async () => {
    let resolveRead: ((config: ConnectorNetworkConfig) => void) | undefined
    const read = vi.fn(
      () =>
        new Promise<ConnectorNetworkConfig>((resolve) => {
          resolveRead = resolve
        }),
    )
    const { context, wrapper } = setup(networkClient({ read }))
    expect(wrapper.find('.source-network[role="group"]').exists()).toBe(true)
    expect(wrapper.text()).not.toContain('正在读取')

    resolveRead?.({ mode: 'environment' })
    await flushPromises()
    expect(read).toHaveBeenCalledTimes(1)
    expect(activeMode(wrapper)).toBe('environment')
    wrapper.unmount()
    context.dispose()
  })

  const renders: ReadonlyArray<readonly [string, ConnectorNetworkConfig, boolean]> = [
    ['direct', { mode: 'direct' }, false],
    ['environment', { mode: 'environment' }, false],
    [
      'manual',
      { mode: 'manual', proxy: { scheme: 'socks5', host: '127.0.0.1', port: 7890 } },
      true,
    ],
  ]

  it.each(renders)('reads and renders %s config', async (mode, config, hasManualFields) => {
    const read = vi.fn(async () => config)
    const { context, wrapper } = setup(networkClient({ read }))
    await flushPromises()

    expect(read).toHaveBeenCalledTimes(1)
    expect(activeMode(wrapper)).toBe(mode)
    expect(wrapper.find('input[aria-label$="代理服务器"]').exists()).toBe(hasManualFields)
    if (config.mode === 'manual') {
      expect(inputValue(wrapper, 'input[aria-label$="代理服务器"]')).toBe(config.proxy.host)
      expect(wrapper.get('button[aria-label$="代理协议"]').text()).toContain(
        config.proxy.scheme === 'http' ? 'HTTP' : 'SOCKS5',
      )
      expect(inputValue(wrapper, 'input[aria-label$="代理端口"]')).toBe(String(config.proxy.port))
    }
    if (config.mode === 'environment') {
      const example = wrapper.get('pre[aria-label="环境变量示例"]')
      expect(example.text()).toContain('HTTP_PROXY=http://127.0.0.1:7890')
      expect(example.text()).toContain('NO_PROXY=localhost,.internal.example')
    } else {
      expect(wrapper.find('pre[aria-label="环境变量示例"]').exists()).toBe(false)
    }
    wrapper.unmount()
    context.dispose()
  })

  it('ignores an in-flight read from the previous connection and loads the next one', async () => {
    let resolveFirst: ((config: ConnectorNetworkConfig) => void) | undefined
    const read = vi.fn((baseUrl: string) => {
      if (baseUrl === 'http://127.0.0.1:8091') {
        return new Promise<ConnectorNetworkConfig>((resolve) => {
          resolveFirst = resolve
        })
      }
      return Promise.resolve<ConnectorNetworkConfig>({ mode: 'environment' })
    })
    const { context, wrapper } = setup(networkClient({ read }))
    context.registry.register({
      source: {
        id: 'next-source',
        displayName: 'Next',
        connectionId: 'next',
        defaultBaseUrl: 'http://127.0.0.1:8092',
      },
      probe: async () => ({ status: 'online', checkedAt: 1 }),
    })

    await wrapper.setProps({ connectionId: 'next' })
    await flushPromises()
    expect(activeMode(wrapper)).toBe('environment')

    resolveFirst?.({ mode: 'manual', proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 } })
    await flushPromises()
    expect(activeMode(wrapper)).toBe('environment')
    expect(wrapper.find('input[aria-label$="代理服务器"]').exists()).toBe(false)
    wrapper.unmount()
    context.dispose()
  })

  it('tests the draft without saving, then saves edits and refreshes health', async () => {
    const save = vi.fn(async () => undefined)
    const test = vi.fn(
      async (): Promise<ConnectorNetworkTestResult> => ({ status: 'ok', latencyMs: 25 }),
    )
    const { context, wrapper, refresh } = setup(networkClient({ save, test }))
    await flushPromises()
    expect(buttonByText(wrapper, '保存')?.attributes('disabled')).toBeDefined()

    await modeButton(wrapper, 'manual')?.trigger('click')
    await selectScheme(wrapper, 'SOCKS5')
    await wrapper.get('input[aria-label$="代理服务器"]').setValue('127.0.0.1')
    await wrapper.get('input[aria-label$="代理端口"]').setValue('7890')
    expect(wrapper.text()).toContain('未保存')
    const manual: ConnectorNetworkConfig = {
      mode: 'manual',
      proxy: { scheme: 'socks5', host: '127.0.0.1', port: 7890 },
    }

    await buttonByText(wrapper, '测试连通性')?.trigger('click')
    await flushPromises()
    expect(test).toHaveBeenCalledWith('http://127.0.0.1:8091', manual, undefined)
    expect(wrapper.text()).toContain('正常 · 25ms')
    expect(save).not.toHaveBeenCalled()

    await buttonByText(wrapper, '保存')?.trigger('click')
    await flushPromises()
    expect(save).toHaveBeenCalledWith('http://127.0.0.1:8091', manual, undefined)
    expect(refresh).toHaveBeenCalledWith({ names: new Set(['source']), force: true })
    expect(buttonByText(wrapper, '保存')?.attributes('disabled')).toBeDefined()
    expect(wrapper.text()).not.toContain('未保存')
    wrapper.unmount()
    context.dispose()
  })

  it.each([
    ['validation failure', '', '7890', '请填写代理服务器地址', false],
    ['connector test failure', '127.0.0.1', '7890', '测试失败（代理握手）：CONNECT 407', true],
  ])('shows %s without saving', async (_label, host, port, message, callsConnector) => {
    const test = vi.fn(
      async (): Promise<ConnectorNetworkTestResult> => ({
        status: 'failed',
        stage: 'proxy-handshake',
        message: 'CONNECT 407',
      }),
    )
    const save = vi.fn(async () => undefined)
    const { context, wrapper } = setup(
      networkClient({
        read: async () => ({
          mode: 'manual',
          proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 },
        }),
        save,
        test,
      }),
    )
    await flushPromises()
    await wrapper.get('input[aria-label$="代理服务器"]').setValue(host)
    await wrapper.get('input[aria-label$="代理端口"]').setValue(port)
    await buttonByText(wrapper, '测试连通性')?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain(message)
    expect(test).toHaveBeenCalledTimes(callsConnector ? 1 : 0)
    expect(save).not.toHaveBeenCalled()
    wrapper.unmount()
    context.dispose()
  })

  it('keeps the dirty draft and shows the connector error when save fails', async () => {
    const save = vi.fn(async () => {
      throw new Error('INVALID_REQUEST: proxy port invalid')
    })
    const { context, wrapper } = setup(
      networkClient({
        read: async () => ({
          mode: 'manual',
          proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 },
        }),
        save,
      }),
    )
    await flushPromises()
    await wrapper.get('input[aria-label$="代理服务器"]').setValue('127.0.0.1')
    await wrapper.get('input[aria-label$="代理端口"]').setValue('9000')
    await buttonByText(wrapper, '保存')?.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('INVALID_REQUEST: proxy port invalid')
    expect(wrapper.text()).toContain('未保存')
    expect(buttonByText(wrapper, '保存')?.attributes('disabled')).toBeUndefined()
    wrapper.unmount()
    context.dispose()
  })

  it('renders unsupported connectors as a dedicated state', async () => {
    const read = vi
      .fn<ConnectorNetworkClient['read']>()
      .mockRejectedValue(
        new KLineChartError(ERROR_CODES.UNSUPPORTED_CAPABILITY, 'missing endpoint'),
      )
    const { context, wrapper } = setup(networkClient({ read }))
    await flushPromises()
    expect(wrapper.text()).toContain('此连接器不提供代理设置')
    expect(wrapper.find('[aria-label$="代理模式"]').exists()).toBe(false)
    wrapper.unmount()
    context.dispose()
  })

  it.each([
    [
      'unreachable',
      new KLineChartError(ERROR_CODES.CONNECTOR_UNREACHABLE, 'Failed to fetch'),
      '连接器未连接',
    ],
    ['unavailable', new Error('offline'), '读取代理设置失败：offline'],
  ])('shows %s load failure and retries explicitly', async (_label, failure, message) => {
    const read = vi
      .fn<ConnectorNetworkClient['read']>()
      .mockRejectedValueOnce(failure)
      .mockResolvedValueOnce({ mode: 'environment' })
    const { context, wrapper } = setup(networkClient({ read }))
    await flushPromises()
    expect(wrapper.text()).toContain(message)

    await buttonByText(wrapper, '重试')?.trigger('click')
    await flushPromises()
    expect(read).toHaveBeenCalledTimes(2)
    expect(activeMode(wrapper)).toBe('environment')
    wrapper.unmount()
    context.dispose()
  })

  it.each(['save', 'test'] as const)(
    'shows unreachable state when %s discovers the connector is offline',
    async (action) => {
      const unreachable = new KLineChartError(
        ERROR_CODES.CONNECTOR_UNREACHABLE,
        '[connector/network] network error: Failed to fetch',
      )
      const network = networkClient({
        ...(action === 'save'
          ? { save: vi.fn(async () => Promise.reject(unreachable)) }
          : { test: vi.fn(async () => Promise.reject(unreachable)) }),
      })
      const { context, wrapper } = setup(network)
      await flushPromises()
      if (action === 'save') await modeButton(wrapper, 'environment')?.trigger('click')
      await buttonByText(wrapper, action === 'save' ? '保存' : '测试连通性')?.trigger('click')
      await flushPromises()
      expect(wrapper.text()).toContain('连接器未连接')
      expect(wrapper.text()).not.toContain('代理设置不可用')
      wrapper.unmount()
      context.dispose()
    },
  )
})
