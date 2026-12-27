// 浏览器 Agent 宿主入口：在 SharedWorker 或 DedicatedWorker 中加载，页面不得引用本入口。
export { type BrowserAgentHostOptions, startBrowserAgentHost } from './browser/impl/start-host.js'
