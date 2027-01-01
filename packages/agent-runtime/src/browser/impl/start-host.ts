/**
 * 浏览器宿主启动：装配设置存储与会话存储，然后按运行环境在 SharedWorker 或 DedicatedWorker 中接收页面连接。
 *
 * SharedWorker 保留多标签共享；WebView 等没有 SharedWorker 的环境回退到当前页面的 DedicatedWorker。
 */

import type { ImageProcessor } from '@earendil-works/pi-durable/tools'
import { AgentHost } from '../../host/impl/agent-host.js'
import { AgentSettingsStore } from '../../host/impl/agent-settings.js'
import { logProviderDiagnostic } from '../../provider-openai-compatible/diagnostics.js'
import type { ProviderDiagnostic } from '../../provider-openai-compatible/types.js'
import { startAgentHostInDedicatedWorker, startAgentHostInSharedWorker } from './host-worker.js'
import { createIndexedDbSettingsStorage } from './indexeddb-settings-storage.js'
import { createBrowserRuntimeSessions } from './sessions.js'

/** 浏览器宿主的配置选项。 */
export interface BrowserAgentHostOptions {
  /** 浏览器宿主提供的 WASM 图片处理器；由 Worker 入口加载并注入。 */
  readonly imageProcessor: ImageProcessor
  /** 设置文档的数据库名，可替换用于隔离。 */
  readonly settingsDatabaseName?: string
  /** 会话数据库名，可替换用于隔离。 */
  readonly sessionDatabaseName?: string
  /** 可替换的 fetch，测试与诊断用。 */
  readonly fetch?: typeof globalThis.fetch
  /** 接收 Provider 诊断；默认输出到 worker 控制台。 */
  readonly diagnostics?: (diagnostic: ProviderDiagnostic) => void
}

/** SharedWorker 全局作用域暴露 connect 事件，据此区分两种 Worker 环境。 */
function isSharedWorkerScope(value: unknown): boolean {
  return typeof value === 'object' && value !== null && 'onconnect' in value
}

/**
 * 启动浏览器 Agent 宿主。
 * @returns 宿主实例，通常由 Worker 长期持有到进程结束。
 */
export function startBrowserAgentHost(options: BrowserAgentHostOptions): AgentHost {
  const settings = new AgentSettingsStore(
    createIndexedDbSettingsStorage(options.settingsDatabaseName),
  )
  const hostOptions = {
    settings,
    createSessions: () =>
      createBrowserRuntimeSessions(
        options.sessionDatabaseName === undefined
          ? {}
          : { databaseName: options.sessionDatabaseName },
      ),
    imageProcessor: options.imageProcessor,
    providerRuntime: 'browser' as const,
    diagnostics: options.diagnostics ?? logProviderDiagnostic,
    ...(options.fetch === undefined ? {} : { fetch: options.fetch }),
  }
  return isSharedWorkerScope(globalThis)
    ? startAgentHostInSharedWorker(hostOptions)
    : startAgentHostInDedicatedWorker(hostOptions)
}
