/** Script Worker 宿主运行层：每个线程用一条运行记录持有脚本全部运行期状态。 */
import type { DrawingObject, IndicatorSeries } from '@363045841yyt/klinechart-plot-contracts'
import type { LogEvent } from '../../contracts/log.js'
import {
  SCRIPT_WORKER_PROTOCOL_ERROR_CODES,
  ScriptWorkerProtocolError,
} from '../../errors.js'
import { applyDrawingDelta } from '../../execution/session/impl/drawingDelta.js'
import type { QuickJSScriptDefinition } from '../../quickjs/types.js'
import type { CompilationHost, CompilationLease } from '../compiler/types.js'
import type { SecurityRequest } from '../../request/types.js'
import { encodeRunInput, inputTransferList } from '../transport/impl/input.js'
import { unpackIndicatorSeries } from '../transport/impl/series.js'
import { needsFullFrame } from './fullFrame.js'
import { createScriptThreadPort } from './scriptThreadPort.js'
import type {
  ScriptRequestsInput,
  ScriptRunInput,
  ScriptRunResult,
  ScriptThread,
  ScriptWorker,
} from '../types.js'

/** 单个脚本在本线程上的运行记录：编译租约、安装状态、输入基线基点和输出增量只在这里维护。 */
interface WorkerScriptRuntime {
  readonly lease: CompilationLease
  readonly trusted: boolean
  installed: boolean
  /** Worker 已确认应用的 K 线根数；补丁基点超出它时改发全量，失败清空。 */
  applied?: number
  /** 上一轮完整输出序列；下一轮只解包变化段。 */
  series?: IndicatorSeries
  /** 当前绘图增量；未变化对象保留引用。 */
  drawings: readonly DrawingObject[]
}

/** 响应类型不匹配属于协议错误；宿主据此终止线程并由池重建。 */
function responseMismatch(expected: string, actual: string): ScriptWorkerProtocolError {
  return new ScriptWorkerProtocolError(
    SCRIPT_WORKER_PROTOCOL_ERROR_CODES.RESPONSE_MISMATCH,
    `Script Worker 响应类型不匹配：期望 ${expected}，收到 ${actual}`,
  )
}

/** 响应解包失败属于协议错误；保留原始 cause 供诊断。 */
function responseInvalid(cause: unknown): ScriptWorkerProtocolError {
  return new ScriptWorkerProtocolError(
    SCRIPT_WORKER_PROTOCOL_ERROR_CODES.RESPONSE_INVALID,
    'Script Worker 响应解包失败',
    { cause },
  )
}

/**
 * 创建脚本执行端口。
 *
 * @param thread - 宿主线程；Web Worker 或 worker_threads 由调用方适配
 * @param onOutput - 脚本输出的接收方
 * @param compiler - 池持有的编译宿主，用于取得编译产物
 */
export function createScriptWorker(
  thread: ScriptThread,
  onOutput: (id: string, events: readonly LogEvent[]) => void,
  compiler: CompilationHost,
): ScriptWorker {
  let nextRequestId = 0
  const runtimes = new Map<string, WorkerScriptRuntime>()
  const preparing = new Set<CompilationLease>()
  let ready: Promise<void> = Promise.resolve()

  const port = createScriptThreadPort(thread, onOutput, () => {
    for (const runtime of runtimes.values()) runtime.lease.release()
    for (const lease of preparing) lease.release()
    runtimes.clear()
    preparing.clear()
  })

  /** 串行化本线程请求；失败只影响当前调用，不污染后续队列。 */
  function enqueue<T>(operation: () => Promise<T>): Promise<T> {
    const result = ready.then(operation)
    ready = result.then(
      () => {},
      () => {},
    )
    return result
  }

  /** 协议错误代表线程状态不可信任，必须终止线程；脚本错误保留会话。 */
  async function execute<T>(operation: () => Promise<T>): Promise<T> {
    try {
      return await operation()
    } catch (error) {
      if (error instanceof ScriptWorkerProtocolError) port.dispose(error)
      throw error
    }
  }

  /** 取已编译的运行记录；不创建缺失记录。 */
  function requireRuntime(id: string): WorkerScriptRuntime {
    const runtime = runtimes.get(id)
    if (!runtime) throw new Error(`脚本尚未准备：${id}`)
    return runtime
  }

  /** 编译并读取声明；成功后整体替换该脚本的运行记录。 */
  function compile(
    id: string,
    source: string,
    libraries: readonly import('../../quickjs/types.js').QuickJSLibrary[] | undefined,
    trusted: boolean,
  ): Promise<QuickJSScriptDefinition> {
    const lease = compiler.acquire(source, libraries)
    preparing.add(lease)
    return lease.module
      .then((module) => {
        if (port.failure) throw port.failure
        return port.request({
          requestId: ++nextRequestId,
          type: 'prepare',
          id,
          module,
          trusted,
        })
      })
      .then((response) => {
        if (response.type !== 'prepare') throw responseMismatch('prepare', response.type)
        runtimes.get(id)?.lease.release()
        runtimes.set(id, { lease, trusted, installed: false, drawings: [] })
        return response.definition
      })
      .catch((error: unknown) => {
        lease.release()
        throw port.failure ?? error
      })
      .finally(() => {
        preparing.delete(lease)
      })
  }

  /** 首次执行前安装运行态；同一脚本成功安装一次。 */
  function ensureInstalled(id: string, runtime: WorkerScriptRuntime): Promise<void> {
    if (runtime.installed) return Promise.resolve()
    return runtime.lease.module
      .then((module) => {
        if (port.failure) throw port.failure
        return port.request({
          requestId: ++nextRequestId,
          type: 'install',
          id,
          module,
          trusted: runtime.trusted,
        })
      })
      .then((response) => {
        if (response.type !== 'install') throw responseMismatch('install', response.type)
        runtime.installed = true
      })
  }

  /** 执行一轮脚本；基线只在完整成功后推进，任一失败清空以便下次整帧重建。 */
  async function runOperation(id: string, runInput: ScriptRunInput): Promise<ScriptRunResult> {
    const runtime = requireRuntime(id)
    await ensureInstalled(id, runtime)
    if (port.failure) throw port.failure
    const reset = needsFullFrame(runtime.applied, runInput.change)
    const patch = encodeRunInput(runInput, reset)
    try {
      const response = await port.request(
        {
          requestId: ++nextRequestId,
          type: 'run',
          id,
          input: patch,
          params: runInput.params,
          realtime: runInput.realtime,
        },
        inputTransferList(patch),
      )
      if (response.type !== 'run') throw responseMismatch('run', response.type)
      let series: IndicatorSeries
      let drawings: readonly DrawingObject[]
      try {
        series = unpackIndicatorSeries(response.series, runtime.series)
        const deltaCollection = unpackIndicatorSeries(response.drawingDelta.series)
        drawings = applyDrawingDelta(runtime.drawings, {
          reset: response.drawingDelta.reset,
          upsert: deltaCollection.drawings ?? [],
          remove: response.drawingDelta.remove,
        })
      } catch (cause) {
        throw responseInvalid(cause)
      }
      runtime.series = series
      runtime.drawings = drawings
      runtime.applied = runInput.bars.length
      return {
        series: { ...series, drawings },
        alerts: response.alerts,
        alertReferences: response.alertReferences,
      }
    } catch (error) {
      runtime.applied = undefined
      throw error
    }
  }

  /** 求值跨周期请求；不修改行情基线。 */
  async function requestsOperation(
    id: string,
    requestInput: ScriptRequestsInput,
  ): Promise<readonly SecurityRequest[]> {
    const runtime = requireRuntime(id)
    await ensureInstalled(id, runtime)
    if (port.failure) throw port.failure
    const response = await port.request({
      requestId: ++nextRequestId,
      type: 'requests',
      id,
      params: requestInput.params,
      symbol: requestInput.symbol,
    })
    if (response.type !== 'requests') throw responseMismatch('requests', response.type)
    return response.requests
  }

  /** 删除运行记录并通知 Worker 释放对应会话。 */
  async function releaseOperation(id: string): Promise<void> {
    const runtime = runtimes.get(id)
    runtime?.lease.release()
    runtimes.delete(id)
    if (!port.failure) await port.request({ requestId: ++nextRequestId, type: 'release', id })
  }

  return {
    prepare(id, source, libraries, trusted = false) {
      return enqueue(() => execute(() => compile(id, source, libraries, trusted)))
    },

    run(id: string, runInput: ScriptRunInput): Promise<ScriptRunResult> {
      return enqueue(() => execute(() => runOperation(id, runInput)))
    },

    requests(id, requestInput) {
      return enqueue(() => execute(() => requestsOperation(id, requestInput)))
    },

    release(id) {
      return enqueue(() => execute(() => releaseOperation(id)))
    },

    dispose() {
      port.dispose()
    },
  }
}
