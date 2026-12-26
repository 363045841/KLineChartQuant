/**
 * 网络设置草稿转换：模式判别、端口校验与阶段文案。
 */
import {
  type ConnectorNetworkClient,
  type ConnectorNetworkConfig,
  type ConnectorNetworkTestStage,
  MarketDataContext,
} from '@363045841yyt/klinechart-core/market-data'
import { describe, expect, it } from 'vitest'
import {
  type ConnectorNetworkDraft,
  configFromDraft,
  draftFromConfig,
  isConnectorNetworkDirty,
  networkTestStageLabel,
  useConnectorNetworkSettings,
} from '../useConnectorNetworkSettings.js'

type Converted = { ok: true; config: ConnectorNetworkConfig } | { ok: false; message: string }

describe('connector network draft conversion', () => {
  const projections: ReadonlyArray<
    readonly [string, ConnectorNetworkConfig, ConnectorNetworkDraft]
  > = [
    ['direct', { mode: 'direct' }, { mode: 'direct', scheme: 'http', host: '', port: '' }],
    [
      'environment',
      { mode: 'environment' },
      { mode: 'environment', scheme: 'http', host: '', port: '' },
    ],
    [
      'manual',
      { mode: 'manual', proxy: { scheme: 'socks5', host: '127.0.0.1', port: 7890 } },
      { mode: 'manual', scheme: 'socks5', host: '127.0.0.1', port: '7890' },
    ],
  ]

  it.each(projections)('projects %s config into a draft', (_label, config, draft) => {
    expect(draftFromConfig(config)).toEqual(draft)
  })

  const conversions: ReadonlyArray<readonly [string, ConnectorNetworkDraft, Converted]> = [
    [
      'direct mode ignores proxy fields',
      { mode: 'direct', scheme: 'http', host: '', port: '' },
      { ok: true, config: { mode: 'direct' } },
    ],
    [
      'manual trims host and parses port',
      { mode: 'manual', scheme: 'socks5', host: ' 127.0.0.1 ', port: ' 1080 ' },
      {
        ok: true,
        config: { mode: 'manual', proxy: { scheme: 'socks5', host: '127.0.0.1', port: 1080 } },
      },
    ],
    [
      'manual rejects empty host',
      { mode: 'manual', scheme: 'http', host: '  ', port: '7890' },
      { ok: false, message: '请填写代理服务器地址' },
    ],
    [
      'manual rejects scheme or path in host',
      { mode: 'manual', scheme: 'http', host: 'http://127.0.0.1', port: '7890' },
      { ok: false, message: '代理服务器只能填写主机名或 IP，不含端口和路径' },
    ],
    [
      'manual rejects empty port',
      { mode: 'manual', scheme: 'http', host: '127.0.0.1', port: '' },
      { ok: false, message: '代理端口必须是 1-65535 的整数' },
    ],
    [
      'manual rejects fractional port',
      { mode: 'manual', scheme: 'http', host: '127.0.0.1', port: '78.5' },
      { ok: false, message: '代理端口必须是 1-65535 的整数' },
    ],
    [
      'manual rejects zero port',
      { mode: 'manual', scheme: 'http', host: '127.0.0.1', port: '0' },
      { ok: false, message: '代理端口必须是 1-65535 的整数' },
    ],
    [
      'manual rejects port above range',
      { mode: 'manual', scheme: 'http', host: '127.0.0.1', port: '65536' },
      { ok: false, message: '代理端口必须是 1-65535 的整数' },
    ],
  ]

  it.each(conversions)('converts drafts: %s', (_label, draft, expected) => {
    expect(configFromDraft(draft)).toEqual(expected)
  })

  const labels: ReadonlyArray<readonly [ConnectorNetworkTestStage, string]> = [
    ['proxy-connect', '连接代理'],
    ['proxy-handshake', '代理握手'],
    ['upstream', '访问上游'],
  ]

  it.each(labels)('labels %s stage as %s', (stage, label) => {
    expect(networkTestStageLabel(stage)).toBe(label)
  })

  const dirtyCases: ReadonlyArray<
    readonly [string, ConnectorNetworkConfig, ConnectorNetworkDraft, boolean]
  > = [
    [
      'same direct mode',
      { mode: 'direct' },
      { mode: 'direct', scheme: 'http', host: '', port: '' },
      false,
    ],
    [
      'same manual proxy after normalization',
      { mode: 'manual', proxy: { scheme: 'socks5', host: '127.0.0.1', port: 7890 } },
      { mode: 'manual', scheme: 'socks5', host: ' 127.0.0.1 ', port: ' 7890 ' },
      false,
    ],
    [
      'mode changed',
      { mode: 'direct' },
      { mode: 'environment', scheme: 'http', host: '', port: '' },
      true,
    ],
    [
      'proxy changed',
      { mode: 'manual', proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 } },
      { mode: 'manual', scheme: 'socks5', host: '127.0.0.1', port: '7890' },
      true,
    ],
    [
      'invalid draft is dirty',
      { mode: 'manual', proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 } },
      { mode: 'manual', scheme: 'http', host: '', port: '7890' },
      true,
    ],
  ]

  it.each(dirtyCases)('derives dirty for %s', (_label, saved, draft, expected) => {
    expect(isConnectorNetworkDirty(saved, draft)).toBe(expected)
  })
})

describe('connector network state owner', () => {
  it('guards draft actions before ready and derives dirty from saved/draft', async () => {
    const network: ConnectorNetworkClient = {
      read: async () => ({
        mode: 'manual',
        proxy: { scheme: 'http', host: '127.0.0.1', port: 7890 },
      }),
      save: async () => undefined,
      test: async () => ({ status: 'ok', latencyMs: 1 }),
    }
    const context = new MarketDataContext(undefined, { connectorNetwork: network })
    context.registry.register({
      source: {
        id: 'source',
        displayName: 'Source',
        connectionId: 'conn',
        defaultBaseUrl: 'http://127.0.0.1:8091',
      },
      probe: async () => ({ status: 'online', checkedAt: 1 }),
    })
    const settings = useConnectorNetworkSettings(context)

    expect(settings.state.value).toBeNull()
    expect(settings.dirty.value).toBe(false)
    settings.setHost('ignored')
    settings.setScheme('socks5')
    settings.setMode('direct')
    expect(settings.state.value).toBeNull()

    await settings.load('conn')
    expect(settings.state.value).toMatchObject({
      phase: 'ready',
      draft: { mode: 'manual', scheme: 'http', host: '127.0.0.1', port: '7890' },
    })
    expect(settings.dirty.value).toBe(false)

    settings.setScheme('invalid')
    expect(settings.dirty.value).toBe(false)
    settings.setScheme('socks5')
    expect(settings.dirty.value).toBe(true)
    expect(settings.state.value).toMatchObject({ phase: 'ready', draft: { scheme: 'socks5' } })

    settings.reset()
    expect(settings.state.value).toBeNull()
    expect(settings.dirty.value).toBe(false)
    context.dispose()
  })
})
