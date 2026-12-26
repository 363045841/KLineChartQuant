/**
 * 文档级 Agent 客户端单例。
 *
 * 一个 document 只有一个客户端：多个图表标签、多次面板开合都复用同一份连接，
 * 因此锁、会话与 Provider 在结构上就不会重复。测试可用工厂钩子替换。
 */

import {
  type AgentHostTransport,
  createAgentHostClient,
} from '@363045841yyt/klinechart-agent-runtime/browser'
import { type ChartAgentClient, createChartAgentClient } from './chart-agent-client.js'
import { ChartToolHost } from './chart-tool-host.js'
import { connectSharedWorkerTransport } from './shared-worker-transport.js'

let client: ChartAgentClient | undefined
let createTransport: () => AgentHostTransport = connectSharedWorkerTransport

/**
 * 替换 Agent 传输工厂。
 *
 * 桌面端的宿主在主进程，页面改用 preload 桥；浏览器与测试默认用 SharedWorker。
 * @param factory 传输工厂；`null` 恢复 SharedWorker 默认值
 */
export function __setAgentTransportFactory(factory: (() => AgentHostTransport) | null): void {
  createTransport = factory ?? connectSharedWorkerTransport
}

/** 取当前文档的 Agent 客户端；首次访问时建立连接。 */
export function getChartAgentClient(): ChartAgentClient {
  client ??= createDefaultClient()
  return client
}

/** 默认实现：SharedWorker 传输 + 图表工具端口 + 宿主客户端。 */
function createDefaultClient(): ChartAgentClient {
  const tools = new ChartToolHost()
  const host = createAgentHostClient({
    transport: createTransport(),
    toolHost: tools,
  })
  return createChartAgentClient(host, tools)
}
