/**
 * 行情管理面板的 Connector 网络设置视图模型。
 *
 * 配置由 Connector 持有；这里只加载到草稿、调用控制面保存/测试并维护界面状态，
 * 不读写 localStorage，也不在加载失败时猜测默认值。
 */
import { ERROR_CODES, isKLineChartError } from '@363045841yyt/klinechart-core'
import type {
  ConnectorNetworkConfig,
  ConnectorNetworkTestResult,
  ConnectorNetworkTestStage,
  ConnectorProxyScheme,
  MarketDataContext,
} from '@363045841yyt/klinechart-core/market-data'
import { ref } from 'vue'
import { useMarketDataContext } from './useMarketDataContext.js'

const CONNECTOR_NETWORK_MODES = ['direct', 'environment', 'manual'] as const
export type ConnectorNetworkMode = (typeof CONNECTOR_NETWORK_MODES)[number]

const CONNECTOR_PROXY_SCHEMES: readonly ConnectorProxyScheme[] = ['http', 'socks5']

export interface ConnectorNetworkDraft {
  mode: ConnectorNetworkMode
  scheme: ConnectorProxyScheme
  host: string
  port: string
}

export type ConnectorNetworkTestOutcome =
  | { kind: 'idle' }
  | { kind: 'error'; message: string }
  | { kind: 'result'; result: ConnectorNetworkTestResult }

export type ConnectorNetworkState =
  | { phase: 'loading' }
  | { phase: 'unsupported' }
  | { phase: 'unavailable'; message: string }
  | {
      phase: 'ready'
      saved: ConnectorNetworkConfig
      draft: ConnectorNetworkDraft
      dirty: boolean
      busy: 'idle' | 'saving' | 'testing'
      error: string
      test: ConnectorNetworkTestOutcome
    }

/** 判断字符串是否是受支持的代理协议。 */
export function isConnectorProxyScheme(value: string): value is ConnectorProxyScheme {
  return CONNECTOR_PROXY_SCHEMES.some((scheme) => scheme === value)
}

/** 把持久化配置投影为表单草稿；非手动模式保留空白的手动字段。 */
export function draftFromConfig(config: ConnectorNetworkConfig): ConnectorNetworkDraft {
  if (config.mode === 'manual') {
    return {
      mode: 'manual',
      scheme: config.proxy.scheme,
      host: config.proxy.host,
      port: String(config.proxy.port),
    }
  }
  return { mode: config.mode, scheme: 'http', host: '', port: '' }
}

/** 校验草稿并转换为协议配置；无效输入返回面向用户的错误文案。 */
export function configFromDraft(
  draft: ConnectorNetworkDraft,
): { ok: true; config: ConnectorNetworkConfig } | { ok: false; message: string } {
  if (draft.mode !== 'manual') return { ok: true, config: { mode: draft.mode } }
  const host = draft.host.trim()
  if (host.length === 0) return { ok: false, message: '请填写代理服务器地址' }
  if (/\s|\//u.test(host)) return { ok: false, message: '代理服务器只能填写主机名或 IP，不含端口和路径' }
  const portText = draft.port.trim()
  if (!/^[0-9]+$/u.test(portText)) return { ok: false, message: '代理端口必须是 1-65535 的整数' }
  const port = Number(portText)
  if (port < 1 || port > 65535) return { ok: false, message: '代理端口必须是 1-65535 的整数' }
  return {
    ok: true,
    config: {
      mode: 'manual',
      proxy: { scheme: draft.scheme, host, port },
    },
  }
}

/** 测试失败阶段的界面文案。 */
export function networkTestStageLabel(stage: ConnectorNetworkTestStage): string {
  switch (stage) {
    case 'proxy-connect':
      return '连接代理'
    case 'proxy-handshake':
      return '代理握手'
    case 'upstream':
      return '访问上游'
  }
}

/** 草稿是否偏离已保存配置。 */
function isDirty(saved: ConnectorNetworkConfig, draft: ConnectorNetworkDraft): boolean {
  const converted = configFromDraft(draft)
  if (!converted.ok) return true
  return JSON.stringify(converted.config) !== JSON.stringify(saved)
}

/** 错误对象的可读消息。 */
function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** 每个连接一份网络设置草稿与操作。 */
export function useConnectorNetworkSettings(context: MarketDataContext = useMarketDataContext()) {
  const states = ref<Record<string, ConnectorNetworkState>>({})

  /** 写入单个连接的状态。 */
  function setState(connectionId: string, state: ConnectorNetworkState): void {
    states.value = { ...states.value, [connectionId]: state }
  }

  /** 更新 ready 状态并重新计算 dirty。 */
  function patchReady(
    connectionId: string,
    updater: (state: Extract<ConnectorNetworkState, { phase: 'ready' }>) => ConnectorNetworkState,
  ): void {
    const current = states.value[connectionId]
    if (!current || current.phase !== 'ready') return
    setState(connectionId, updater(current))
  }

  /** 加载指定连接的网络配置；失败展示为显式不可用状态。 */
  async function loadNetwork(connectionId: string): Promise<void> {
    setState(connectionId, { phase: 'loading' })
    try {
      const saved = await context.readConnectorNetwork(connectionId)
      setState(connectionId, {
        phase: 'ready',
        saved,
        draft: draftFromConfig(saved),
        dirty: false,
        busy: 'idle',
        error: '',
        test: { kind: 'idle' },
      })
    } catch (error) {
      if (isKLineChartError(error, ERROR_CODES.UNSUPPORTED_CAPABILITY)) {
        setState(connectionId, { phase: 'unsupported' })
        return
      }
      setState(connectionId, { phase: 'unavailable', message: errorMessage(error) })
    }
  }

  /** 打开面板时重置并加载全部连接。 */
  function loadNetworks(connectionIds: readonly string[]): void {
    states.value = {}
    for (const id of connectionIds) void loadNetwork(id)
  }

  /** 关闭面板时丢弃草稿，下次打开重新从 Connector 读取。 */
  function resetNetworks(): void {
    states.value = {}
  }

  /** 替换草稿并重新计算 dirty。 */
  function updateDraft(connectionId: string, draft: ConnectorNetworkDraft): void {
    patchReady(connectionId, (state) => ({
      ...state,
      draft,
      dirty: isDirty(state.saved, draft),
      error: '',
      test: { kind: 'idle' },
    }))
  }

  /** 保存草稿；Connector 校验并热应用后刷新该连接下 Provider 的健康状态。 */
  async function saveNetwork(connectionId: string): Promise<void> {
    const current = states.value[connectionId]
    if (!current || current.phase !== 'ready' || current.busy !== 'idle') return
    const converted = configFromDraft(current.draft)
    if (!converted.ok) {
      setState(connectionId, { ...current, error: converted.message })
      return
    }
    setState(connectionId, { ...current, busy: 'saving', error: '' })
    try {
      await context.saveConnectorNetwork(connectionId, converted.config)
      const names = new Set(
        context.registry
          .getAll()
          .filter(
            (provider) =>
              (provider.source.connectionId ?? provider.source.id) === connectionId,
          )
          .map((provider) => provider.source.id),
      )
      setState(connectionId, {
        phase: 'ready',
        saved: converted.config,
        draft: draftFromConfig(converted.config),
        dirty: false,
        busy: 'idle',
        error: '',
        test: { kind: 'idle' },
      })
      void context.health.refresh({ names, force: true })
    } catch (error) {
      setState(connectionId, { ...current, busy: 'idle', error: errorMessage(error) })
    }
  }

  /** 用当前草稿测试出站连通性，不保存配置。 */
  async function testNetwork(connectionId: string): Promise<void> {
    const current = states.value[connectionId]
    if (!current || current.phase !== 'ready' || current.busy !== 'idle') return
    const converted = configFromDraft(current.draft)
    if (!converted.ok) {
      setState(connectionId, {
        ...current,
        error: converted.message,
        test: { kind: 'idle' },
      })
      return
    }
    setState(connectionId, { ...current, busy: 'testing', error: '' })
    try {
      const result = await context.testConnectorNetwork(connectionId, converted.config)
      patchReady(connectionId, (state) => ({
        ...state,
        busy: 'idle',
        test: { kind: 'result', result },
      }))
    } catch (error) {
      patchReady(connectionId, (state) => ({
        ...state,
        busy: 'idle',
        test: { kind: 'error', message: errorMessage(error) },
      }))
    }
  }

  /** 模板按连接取状态。 */
  function networkState(connectionId: string): ConnectorNetworkState {
    const state = states.value[connectionId]
    return state ?? { phase: 'loading' }
  }

  return {
    networkState,
    loadNetwork,
    loadNetworks,
    resetNetworks,
    updateDraft,
    saveNetwork,
    testNetwork,
  }
}
