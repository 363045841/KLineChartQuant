/**
 * 行情宿主的 Connector 控制面委托：地址解析、缺失依赖与释放后的显式失败。
 */
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { describe, expect, it, vi } from 'vitest'
import { MarketDataContext } from '../context.js'
import type { ConnectorNetworkClient, ConnectorNetworkConfig } from '../../connector/types.js'

const MANUAL: ConnectorNetworkConfig = {
  mode: 'manual',
  proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 },
}

/** 记录调用的控制面替身。 */
function fakeNetworkClient() {
  const calls: Array<{ op: string; baseUrl: string; value?: ConnectorNetworkConfig }> = []
  const client: ConnectorNetworkClient = {
    read: vi.fn(async (baseUrl) => {
      calls.push({ op: 'read', baseUrl })
      return { mode: 'direct' } satisfies ConnectorNetworkConfig
    }),
    save: vi.fn(async (baseUrl, config) => {
      calls.push({ op: 'save', baseUrl, value: config })
    }),
    test: vi.fn(async (baseUrl, config) => {
      calls.push({ op: 'test', baseUrl, value: config })
      return { status: 'ok', latencyMs: 1 } as const
    }),
  }
  return { client, calls }
}

/** 注册一个连接以提供有效地址。 */
function registerConnection(context: MarketDataContext, baseUrl?: string) {
  context.registry.register(
    {
      source: {
        id: 'source',
        displayName: 'Source',
        connectionId: 'conn',
        defaultBaseUrl: baseUrl,
      },
      probe: async () => ({ status: 'online', checkedAt: 1 }),
    },
    baseUrl === undefined ? {} : { baseUrl },
  )
}

describe('MarketDataContext connector network', () => {
  it.each([
    ['read', (context: MarketDataContext) => context.readConnectorNetwork('conn')],
    [
      'save',
      (context: MarketDataContext) => context.saveConnectorNetwork('conn', MANUAL),
    ],
    ['test', (context: MarketDataContext) => context.testConnectorNetwork('conn', MANUAL)],
  ])('fails explicitly when %s has no assembled client', (_op, invoke) => {
    const context = new MarketDataContext()
    registerConnection(context, 'http://127.0.0.1:8091')
    expect(() => invoke(context)).toThrow(KLineChartError)
    expect(() => invoke(context)).toThrow(expect.objectContaining({ code: GENERIC_ERROR_CODES.INVALID_STATE }))
    context.dispose()
  })

  it.each([
    ['unknown connection', 'missing', false, GENERIC_ERROR_CODES.NOT_REGISTERED],
    ['connection without URL', 'conn', true, GENERIC_ERROR_CODES.INVALID_STATE],
  ])('rejects %s before touching the client', (_label, connectionId, noUrl, code) => {
    const { client, calls } = fakeNetworkClient()
    const context = new MarketDataContext(undefined, { connectorNetwork: client })
    if (noUrl) {
      context.registry.register({
        source: { id: 'source', displayName: 'Source', connectionId: 'conn' },
        probe: async () => ({ status: 'online', checkedAt: 1 }),
      })
    } else {
      registerConnection(context, 'http://127.0.0.1:8091')
    }
    expect(() => context.readConnectorNetwork(connectionId)).toThrow(
      expect.objectContaining({ code }),
    )
    expect(calls).toHaveLength(0)
    context.dispose()
  })

  it('resolves the effective connection URL and delegates all operations', async () => {
    const { client, calls } = fakeNetworkClient()
    const context = new MarketDataContext(undefined, { connectorNetwork: client })
    registerConnection(context, 'http://127.0.0.1:8091')
    context.applyConnection('conn', 'http://127.0.0.1:9000')

    await expect(context.readConnectorNetwork('conn')).resolves.toEqual({ mode: 'direct' })
    await expect(context.saveConnectorNetwork('conn', MANUAL)).resolves.toBeUndefined()
    await expect(context.testConnectorNetwork('conn', MANUAL)).resolves.toEqual({
      status: 'ok',
      latencyMs: 1,
    })
    expect(calls).toEqual([
      { op: 'read', baseUrl: 'http://127.0.0.1:9000' },
      { op: 'save', baseUrl: 'http://127.0.0.1:9000', value: MANUAL },
      { op: 'test', baseUrl: 'http://127.0.0.1:9000', value: MANUAL },
    ])
    context.dispose()
  })

  it('fails explicitly after dispose', () => {
    const { client } = fakeNetworkClient()
    const context = new MarketDataContext(undefined, { connectorNetwork: client })
    registerConnection(context, 'http://127.0.0.1:8091')
    context.dispose()
    expect(() => context.readConnectorNetwork('conn')).toThrow(
      expect.objectContaining({ code: GENERIC_ERROR_CODES.DISPOSED }),
    )
  })
})
