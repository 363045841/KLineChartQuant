/**
 * Node 线程入口：只在 Node 宿主加载，浏览器共用的 worker 入口不引入本模块。
 *
 * 浏览器入口若导出这里的 URL，构建工具会把 Node 入口当成静态资源内联成 base64，
 * 既把 Node 源码带进浏览器产物，也让 Worker 地址失去可读性。
 */

/** Node 计算线程入口；由 worker_threads 加载。 */
export const SCRIPT_NODE_WORKER_URL = new URL('./impl/scriptWorker.node.js', import.meta.url)

/** Node 编译线程入口；由 worker_threads 加载。 */
export const COMPILER_NODE_WORKER_URL = new URL(
  './compiler/impl/compilerWorker.node.js',
  import.meta.url,
)
