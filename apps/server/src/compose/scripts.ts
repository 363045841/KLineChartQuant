/**
 * 脚本组合：worker_threads 线程池 + 目录来源。
 *
 * 脚本来源只有两个只读目录：基础目录与 Node 自己的目录；
 * 编译与执行仍然全部经过 ScriptService 与 Worker，不存在第二条链路。
 */

import type { DefinitionRegistry, IndicatorFailure } from '@363045841yyt/klinechart-core/node'
import { builtinScriptSources } from '@363045841yyt/klinechart-script'
import {
  createScriptWorkerPool,
  type ScriptWorkerPoolFactory,
} from '@363045841yyt/klinechart-script/worker'
import {
  COMPILER_NODE_WORKER_URL,
  SCRIPT_NODE_WORKER_URL,
} from '@363045841yyt/klinechart-script/worker/node'
import { createScriptService, type ScriptService } from '@363045841yyt/klinechart-script-chart'
import type { ServerConfig } from '../config.js'
import { createFolderScriptPersistence, type ScriptRoot } from '../node/folderScriptPersistence.js'
import { createWorkerScriptThread } from '../node/scriptThread.js'

/** 线程池工厂：每次装配只创建入口，线程由池按需复用。 */
function createThreadPool(size: number): ScriptWorkerPoolFactory {
  return (runtime) =>
    createScriptWorkerPool({
      ...runtime,
      size,
      createThread: () => createWorkerScriptThread(SCRIPT_NODE_WORKER_URL),
      createCompilerThread: () => createWorkerScriptThread(COMPILER_NODE_WORKER_URL),
    })
}

/** 脚本根目录清单：基础目录可选且必须存在；自身目录缺失按空目录处理。 */
function scriptRoots(config: ServerConfig): readonly ScriptRoot[] {
  return [
    ...(config.scriptBaseDirectory === undefined
      ? []
      : [{ label: 'base', directory: config.scriptBaseDirectory, required: true }]),
    { label: 'scripts', directory: config.scriptsDirectory, required: false },
  ]
}

/** 把注册阶段失败压成一行，用于启动中止时的可读原因。 */
function describeFailure(failure: IndicatorFailure): string {
  const detail = failure.error instanceof Error ? failure.error.message : String(failure.error)
  return `${failure.key}：${detail}`
}

/**
 * 装配脚本服务。
 *
 * 脚本身份由文件路径决定；脚本名（含展示名）与内置或其他脚本冲突时，
 * 注册阶段会记录失败，启动直接中止而不是静默保留一半定义。
 *
 * @param config - 线程数、脚本目录与数据源配置
 * @param definitions - 指标注册表
 * @param isDefinitionReferenced - 脚本是否仍被警报规则引用
 * @returns 已恢复且已注册的脚本服务
 */
export async function composeScripts(
  config: ServerConfig,
  definitions: DefinitionRegistry,
  isDefinitionReferenced: (definitionId: string) => boolean,
): Promise<ScriptService> {
  const service = await createScriptService([], {
    definitions,
    builtinSources: builtinScriptSources,
    persistence: createFolderScriptPersistence({ roots: scriptRoots(config) }),
    createWorkerPool: createThreadPool(config.workers),
    isDefinitionReferenced,
  })
  const rejected = service.failures.peek().filter((failure) => failure.stage === 'register')
  if (rejected.length > 0) {
    service.dispose()
    throw new Error(
      `脚本定义注册失败（存在重名或身份冲突）：${rejected.map(describeFailure).join('；')}`,
    )
  }
  return service
}
