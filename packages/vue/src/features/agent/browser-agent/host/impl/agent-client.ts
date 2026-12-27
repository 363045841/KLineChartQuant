/**
 * 文档级 Agent 客户端的装配。
 *
 * 一个 document 只有一个客户端，所有图表与标签页共享连接；会话与 Provider 在结构上就不重复，
 * 因此可以共用单例，测试时可用工厂替换传输。
 */

import {
  type AgentHostTransport,
  createAgentHostClient,
} from '@363045841yyt/klinechart-agent-runtime/browser'
import { type ChartAgentClient, createChartAgentClient } from './chart-agent-client.js'
import { ChartToolHost } from './chart-tool-host.js'
import { connectAgentWorkerTransport } from './worker-transport.js'

let client: ChartAgentClient | undefined
let createTransport: () => AgentHostTransport = connectAgentWorkerTransport

/**
 * 替换 Agent 宿主的传输工厂。
 *
 * 桌面宿主在 Electron 主进程，页面改走 preload 桥；浏览器与测试默认走 Worker。
 * @param factory 传输工厂；`null` 恢复默认 Worker 传输
 */
export function __setAgentTransportFactory(factory: (() => AgentHostTransport) | null): void {
  createTransport = factory ?? connectAgentWorkerTransport
}

/** 取当前文档的 Agent 客户端，首次访问时创建连接。 */
export function getChartAgentClient(): ChartAgentClient {
  client ??= createDefaultClient()
  return client
}

/** 默认实现：Worker 传输（SharedWorker 优先，DedicatedWorker 回退）+ 图表工具端口 + 宿主客户端。 */
function createDefaultClient(): ChartAgentClient {
  const tools = new ChartToolHost()
  const host = createAgentHostClient({
    transport: createTransport(),
    toolHost: tools,
  })
  return createChartAgentClient(host, tools)
}
