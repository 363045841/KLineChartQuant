/** 浏览器线程与 IndexedDB 存储的真实脚本服务夹具；用例只声明差异项。 */
import type { QuickJSLibrary } from '@363045841yyt/klinechart-script'
import {
  createBrowserCompilerThread,
  createBrowserScriptThread,
  createScriptWorkerPool,
} from '@363045841yyt/klinechart-script/worker'
import {
  createScriptService,
  type ScriptService,
  type ScriptServiceOptions,
} from '@363045841yyt/klinechart-script-chart'
import { createIndexedDbScriptPersistence } from '@363045841yyt/klinechart-script-chart/browser'
import { vi } from 'vitest'
import { NodeScriptWorker } from '../../../../../script/src/worker/__tests__/nodeWorker.js'

// 测试环境用 Node 线程替代浏览器 Worker；仅注入一次，同一 worker 内的用例共享。
vi.stubGlobal('Worker', NodeScriptWorker)

/**
 * 用正式脚本服务组装浏览器线程与 IndexedDB 存储。
 *
 * @param libraries 需要注册的 QuickJS 库
 * @param options 用例差异项；线程与存储默认由浏览器实现补齐
 * @returns 初始化完成的脚本服务
 */
export function createTestScriptService(
  libraries: readonly QuickJSLibrary[],
  options: Omit<ScriptServiceOptions, 'builtinSources' | 'createWorkerPool' | 'persistence'> &
    Partial<Pick<ScriptServiceOptions, 'builtinSources' | 'createWorkerPool' | 'persistence'>>,
): Promise<ScriptService> {
  return createScriptService(libraries, {
    builtinSources: [],
    persistence: createIndexedDbScriptPersistence(),
    createWorkerPool: (runtime) =>
      createScriptWorkerPool({
        ...runtime,
        size: 2,
        createThread: createBrowserScriptThread,
        createCompilerThread: createBrowserCompilerThread,
      }),
    ...options,
  })
}
