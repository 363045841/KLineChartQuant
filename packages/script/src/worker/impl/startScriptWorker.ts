/** Script 计算线程：安装编译产物并执行，不加载 TypeScript 或语言服务。 */
import { type LogEvent, SCRIPT_LOG_LIMIT } from '@363045841yyt/klinechart-plot-contracts'
import {
  SCRIPT_WORKER_PROTOCOL_ERROR_CODES,
  ScriptExecutionError,
  ScriptPlotError,
  ScriptWorkerProtocolError,
} from '../../errors.js'
import { prepareNativeModule } from '../../execution/impl/prepareNativeModule.js'
import { preloadQuickJS, prepareQuickJSModule } from '../../quickjs/impl/runQuickJSModule.js'
import type { PreparedScript } from '../../quickjs/types.js'
import type { WorkerEndpoint } from '../endpoint.js'
import { ScriptInputState } from '../transport/impl/input.js'
import { packIndicatorSeries } from '../transport/impl/series.js'
import type {
  ScriptWorkerFailure,
  ScriptWorkerRequest,
  ScriptWorkerResponse,
} from '../types.js'

/** 单个脚本的线程内会话：安装了运行态脚本与它独占的输入基线。 */
interface ScriptSession {
  readonly script: PreparedScript
  readonly input: ScriptInputState
}

/**
 * 启动计算线程。
 *
 * @param endpoint - 宿主提供的消息端点；浏览器是 Worker 全局，Node 是 parentPort
 */
export function startScriptWorker(endpoint: WorkerEndpoint): void {
  const sessions = new Map<string, ScriptSession>()
  let pending: Promise<void> = Promise.resolve()
  let output: LogEvent[] = []

  /** 日志按请求批量发送，逐 bar 输出不会产生逐条跨线程消息。 */
  function onLog(event: LogEvent): void {
    output.push(event)
    if (output.length > SCRIPT_LOG_LIMIT) output.shift()
  }

  /** 取已安装会话；缺失属于协议不变量破坏，不隐式创建会话。 */
  function requireSession(id: string): ScriptSession {
    const session = sessions.get(id)
    if (!session) {
      throw new ScriptWorkerProtocolError(
        SCRIPT_WORKER_PROTOCOL_ERROR_CODES.SESSION_MISSING,
        `脚本尚未安装：${id}`,
      )
    }
    return session
  }

  /** 编译产物交给后端装配；trusted 决定是否加载 QuickJS。 */
  async function createScript(
    message: Extract<ScriptWorkerRequest, { type: 'prepare' | 'install' }>,
  ): Promise<PreparedScript> {
    // 信任由宿主注册属性决定，原生准备和运行完全不经过 QuickJS。
    if (!message.trusted) await preloadQuickJS()
    const prepare = message.trusted ? prepareNativeModule : prepareQuickJSModule
    return prepare(message.module, onLog)
  }

  /** 只读取声明，读完立即释放临时运行态，不建立会话。 */
  async function prepareRequest(
    message: Extract<ScriptWorkerRequest, { type: 'prepare' }>,
  ): Promise<ScriptWorkerResponse> {
    const script = await createScript(message)
    try {
      return { requestId: message.requestId, type: 'prepare', definition: script.definition }
    } finally {
      script.dispose()
    }
  }

  /** 安装运行态；同一 id 再次安装整体替换旧会话（脚本与输入基线一起替换）。 */
  async function installRequest(
    message: Extract<ScriptWorkerRequest, { type: 'install' }>,
  ): Promise<ScriptWorkerResponse> {
    const script = await createScript(message)
    const previous = sessions.get(message.id)
    sessions.set(message.id, { script, input: new ScriptInputState() })
    previous?.script.dispose()
    return { requestId: message.requestId, type: 'install' }
  }

  /** 分发非编译请求；会话必须先存在，再解码输入。 */
  function runRequest(
    message: Exclude<ScriptWorkerRequest, { type: 'prepare' | 'install' }>,
  ): ScriptWorkerResponse {
    const { requestId, id } = message
    switch (message.type) {
      case 'run': {
        const session = requireSession(id)
        const current = session.input.decode(message.input)
        const result = session.script.run({
          bars: current.bars,
          change: message.input.bars.change,
          params: message.params,
          context: current.context,
          realtime: message.realtime,
        })
        const { drawings: _drawings, drawingDelta, alerts, alertReferences, ...series } = result
        return {
          requestId,
          type: 'run',
          series: packIndicatorSeries(series, message.input.bars.change.start),
          drawingDelta: {
            reset: drawingDelta.reset,
            remove: drawingDelta.remove,
            series: packIndicatorSeries({
              plots: [],
              fills: [],
              drawings: drawingDelta.upsert,
            }),
          },
          alerts,
          alertReferences,
        }
      }
      case 'requests':
        return {
          requestId,
          type: 'requests',
          requests: requireSession(id).script.requests(message.params, message.symbol),
        }
      case 'release': {
        const session = sessions.get(id)
        sessions.delete(id)
        session?.script.dispose()
        return { requestId, type: 'release' }
      }
      default:
        throw new ScriptWorkerProtocolError(
          SCRIPT_WORKER_PROTOCOL_ERROR_CODES.INVALID_REQUEST,
          '未知请求类型',
        )
    }
  }

  /** 把异常转成带类别与错误码的响应；协议错误不伪装成脚本错误。 */
  function failureResponse(requestId: number, cause: unknown): ScriptWorkerResponse {
    let failure: ScriptWorkerFailure
    if (cause instanceof ScriptWorkerProtocolError) {
      failure = {
        kind: 'protocol',
        code: cause.code,
        message: cause.message,
        ...(cause.stack === undefined ? {} : { stack: cause.stack }),
      }
    } else {
      const error = cause instanceof Error ? cause : new Error(String(cause))
      failure = {
        kind: 'script',
        error: {
          name: error.name,
          message: error.message,
          ...(error.stack === undefined ? {} : { stack: error.stack }),
          ...(cause instanceof ScriptExecutionError || cause instanceof ScriptPlotError
            ? { code: cause.code }
            : {}),
          ...(cause instanceof ScriptPlotError
            ? { plotName: cause.plotName, barIndex: cause.barIndex }
            : {}),
        },
      }
    }
    return { requestId, type: 'error', failure }
  }

  /** 执行一个请求；编译失败保留此前的会话，错误只拒绝当前请求。 */
  async function handleRequest(message: ScriptWorkerRequest): Promise<void> {
    const { requestId, id } = message
    output = []
    let response: ScriptWorkerResponse
    try {
      response =
        message.type === 'prepare'
          ? await prepareRequest(message)
          : message.type === 'install'
            ? await installRequest(message)
            : runRequest(message)
    } catch (cause) {
      if (message.type === 'run' && !(cause instanceof ScriptWorkerProtocolError)) {
        const error = cause instanceof Error ? cause : new Error(String(cause))
        onLog({ kind: 'log', level: 'error', time: Date.now(), barIndex: -1, message: error.message })
      }
      response = failureResponse(requestId, cause)
    }
    if (output.length) {
      const logs: ScriptWorkerResponse = { requestId, type: 'output', id, events: output }
      endpoint.postMessage(logs)
    }
    endpoint.postMessage(
      response,
      response.type === 'run'
        ? [response.series.buffer, response.drawingDelta.series.buffer]
        : undefined,
    )
  }

  endpoint.onMessage((data) => {
    const message = data as ScriptWorkerRequest
    pending = pending.then(() => handleRequest(message))
  })
}
