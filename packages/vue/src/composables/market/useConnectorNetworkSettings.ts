/**
 * 网络代理编辑器的单连接状态机。
 *
 * Connector 的持久化配置是唯一事实来源：首次展开才读取，成功直接投影为草稿，
 * 保存/测试由 Connector 执行；不读写 localStorage，也不缓存到其他模块。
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

export type ConnectorNetworkOutcome =
  | { phase: 'unsupported' }
  | { phase: 'unreachable' }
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

/** 单个网络代理面板的请求结果与操作；仅保存请求落定后的结果，不建模请求中间态。 */
export function useConnectorNetworkSettings(context: MarketDataContext = useMarketDataContext()) {
  const state = ref<ConnectorNetworkOutcome | null>(null)
  let pending = false

  /** 写入已经落定的结果。 */
  function setOutcome(next: ConnectorNetworkOutcome): void {
    state.value = next
  }

  /** 仅对 ready 结果更新字段，避免异步回调覆盖已失败的状态。 */
  function patchReady(
    updater: (value: Extract<ConnectorNetworkOutcome, { phase: 'ready' }>) => ConnectorNetworkOutcome,
  ): void {
    if (state.value?.phase !== 'ready') return
    state.value = updater(state.value)
  }

  /** 读取 Connector 持久化配置；请求未返回前不写状态，重复点击只保留一个在途请求。 */
  async function load(connectionId: string): Promise<void> {
    if (pending) return
    pending = true
    try {
      const saved = await context.readConnectorNetwork(connectionId)
      setOutcome({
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
        setOutcome({ phase: 'unsupported' })
      } else if (isKLineChartError(error, ERROR_CODES.CONNECTOR_UNREACHABLE)) {
        setOutcome({ phase: 'unreachable' })
      } else {
        setOutcome({ phase: 'unavailable', message: errorMessage(error) })
      }
    } finally {
      pending = false
    }
  }

  /** 关闭或切换连接时清空结果。 */
  function reset(): void {
    state.value = null
  }

  /** 替换草稿并重新计算 dirty。 */
  function updateDraft(draft: ConnectorNetworkDraft): void {
    patchReady((value) => ({
      ...value,
      draft,
      dirty: isDirty(value.saved, draft),
      error: '',
      test: { kind: 'idle' },
    }))
  }

  /** 保存草稿；Connector 校验并持久化后刷新该连接下 Provider 的健康状态。 */
  async function save(connectionId: string): Promise<void> {
    const currentState = state.value
    if (currentState?.phase !== 'ready' || currentState.busy !== 'idle') return
    const converted = configFromDraft(currentState.draft)
    if (!converted.ok) {
      setOutcome({ ...currentState, error: converted.message })
      return
    }
    setOutcome({ ...currentState, busy: 'saving', error: '' })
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
      setOutcome({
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
      if (isKLineChartError(error, ERROR_CODES.CONNECTOR_UNREACHABLE)) {
        setOutcome({ phase: 'unreachable' })
        return
      }
      setOutcome({ ...currentState, busy: 'idle', error: errorMessage(error) })
    }
  }

  /** 用当前草稿测试出站连通性，不保存配置。 */
  async function test(connectionId: string): Promise<void> {
    const currentState = state.value
    if (currentState?.phase !== 'ready' || currentState.busy !== 'idle') return
    const converted = configFromDraft(currentState.draft)
    if (!converted.ok) {
      setOutcome({ ...currentState, error: converted.message, test: { kind: 'idle' } })
      return
    }
    setOutcome({ ...currentState, busy: 'testing', error: '' })
    try {
      const result = await context.testConnectorNetwork(connectionId, converted.config)
      patchReady((value) => ({
        ...value,
        busy: 'idle',
        test: { kind: 'result', result },
      }))
    } catch (error) {
      if (isKLineChartError(error, ERROR_CODES.CONNECTOR_UNREACHABLE)) {
        setOutcome({ phase: 'unreachable' })
        return
      }
      patchReady((value) => ({
        ...value,
        busy: 'idle',
        test: { kind: 'error', message: errorMessage(error) },
      }))
    }
  }

  return {
    state,
    load,
    reset,
    updateDraft,
    save,
    test,
  }
}
