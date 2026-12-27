/**
 * Agent 宿主 Worker 入口：浏览器多标签共享时运行在 SharedWorker，
 * WebView 等没有 SharedWorker 的环境运行在 DedicatedWorker。
 */

import { startBrowserAgentHost } from '@363045841yyt/klinechart-agent-runtime/browser-host'

startBrowserAgentHost()
