/** 脚本 Worker 入口：客户端不接触线程 QuickJS 与 TypeScript 运行细节；Node 专用入口见 `./node.js`。 */
import { fromEventTarget } from './thread/impl/fromEventTarget.js'
import type { ScriptThread } from './types.js'

export type { CompilationHost, CompilationLease } from './compiler/types.js'
export { createScriptWorker } from './impl/createScriptWorker.js'
export { createScriptWorkerPool } from './impl/createScriptWorkerPool.js'
export type { EventTargetThread } from './thread/impl/fromEventTarget.js'
export { fromEventTarget }

/**
 * 创建浏览器执行线程。
 *
 * URL 必须直接传给 Worker：只有 `new Worker(new URL(...), { type: 'module' })` 这种静态写法，
 * 构建工具才会把入口当 Worker 打包；先存成变量再传会被当成普通资源内联。
 *
 * @returns 浏览器执行线程
 */
export function createBrowserScriptThread(): ScriptThread {
  return fromEventTarget(
    new Worker(new URL('./impl/script.worker.js', import.meta.url), { type: 'module' }),
  )
}

/** 创建浏览器编译线程，入口写法与执行线程保持一致。 */
export function createBrowserCompilerThread(): ScriptThread {
  return fromEventTarget(
    new Worker(new URL('./compiler/impl/compiler.worker.js', import.meta.url), { type: 'module' }),
  )
}

export type {
  ScriptRequestsInput,
  ScriptRunInput,
  ScriptRunResult,
  ScriptThread,
  ScriptWorker,
  ScriptWorkerPool,
  ScriptWorkerPoolFactory,
  ScriptWorkerPoolOptions,
} from './types.js'
export {
  SCRIPT_WORKER_PROTOCOL_ERROR_CODES,
  type ScriptWorkerProtocolErrorCode,
  ScriptWorkerProtocolError,
} from '../errors.js'
export { ScriptThreadFailure } from './types.js'
