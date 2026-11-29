/**
 * HTTP 只读接口：健康、规则、触发记录、品种目录、K 线与指标计算。
 *
 * 只负责路由、请求体读取与状态码映射；业务全部由 handlers 调用共享运行时完成。
 */
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type {
  AlertRule,
  AlertTrigger,
  BarsPage,
  IndicatorDescriptor,
  IndicatorSeriesReadResult,
  InstrumentSearchResult,
} from '@363045841yyt/klinechart-core/node'
import { errorBody, HttpError, httpStatusOf } from './errors.js'

/** 指标目录项：规范定义身份加静态声明。 */
export type IndicatorCatalogEntry = IndicatorDescriptor & { readonly id: string }

/** 接口依赖：由组合根提供运行时与快照读取。 */
export interface HttpHandlers {
  health(): unknown
  rules(): readonly AlertRule[]
  triggers(): readonly AlertTrigger[]
  instruments(query: URLSearchParams, signal: AbortSignal): Promise<InstrumentSearchResult>
  bars(query: URLSearchParams, signal: AbortSignal): Promise<BarsPage>
  indicators(): readonly IndicatorCatalogEntry[]
  indicatorSeries(body: unknown, signal: AbortSignal): Promise<IndicatorSeriesReadResult>
}

/** 请求体上限；指标参数是小结构，超过即拒绝。 */
const BODY_LIMIT_BYTES = 256 * 1024

/** GET 路由集合；用于区分 404 与 405。 */
const GET_ROUTES = new Set([
  '/health',
  '/rules',
  '/triggers',
  '/instruments',
  '/bars',
  '/indicators',
])

/** 统一写回 JSON；响应已结束后不再写入。 */
function writeJson(response: ServerResponse, status: number, body: unknown): void {
  if (response.writableEnded || response.destroyed) return
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(payload),
  })
  response.end(payload)
}

/** 读取并解析 JSON 请求体；空体、超限、类型不对与非法 JSON 都转成 4xx。 */
async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const contentType = request.headers['content-type'] ?? ''
  if (!contentType.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'unsupported-media-type', 'Content-Type must be application/json')
  }
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of request) {
    const buffer = typeof chunk === 'string' ? Buffer.from(chunk) : chunk
    size += buffer.length
    if (size > BODY_LIMIT_BYTES) {
      throw new HttpError(
        413,
        'payload-too-large',
        `Request body exceeds ${BODY_LIMIT_BYTES} bytes`,
      )
    }
    chunks.push(buffer)
  }
  if (size === 0) throw new HttpError(400, 'invalid-body', 'Request body is required')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'invalid-body', 'Request body must be valid JSON')
  }
}

/** 写回错误；客户端已断开时直接放弃。 */
function fail(response: ServerResponse, error: unknown): void {
  if (response.writableEnded || response.destroyed) return
  try {
    writeJson(response, httpStatusOf(error), errorBody(error))
  } catch {
    response.destroy()
  }
}

/** 按方法与路径分派；任何未处理的异常都交给 fail。 */
async function route(
  handlers: HttpHandlers,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const url = new URL(request.url ?? '/', 'http://127.0.0.1')
  const path = url.pathname
  const controller = new AbortController()
  const abort = (): void => {
    if (!response.writableEnded) controller.abort(new Error('Client disconnected'))
  }
  response.on('close', abort)
  try {
    if (request.method === 'GET') {
      switch (path) {
        case '/health':
          return writeJson(response, 200, handlers.health())
        case '/rules':
          return writeJson(response, 200, handlers.rules())
        case '/triggers':
          return writeJson(response, 200, handlers.triggers())
        case '/instruments':
          return writeJson(
            response,
            200,
            await handlers.instruments(url.searchParams, controller.signal),
          )
        case '/bars':
          return writeJson(response, 200, await handlers.bars(url.searchParams, controller.signal))
        case '/indicators':
          return writeJson(response, 200, handlers.indicators())
      }
    }
    if (request.method === 'POST' && path === '/indicators/series') {
      const body = await readJsonBody(request)
      return writeJson(response, 200, await handlers.indicatorSeries(body, controller.signal))
    }
    const allowed = GET_ROUTES.has(path) || path === '/indicators/series'
    writeJson(response, allowed ? 405 : 404, {
      error: allowed ? 'method-not-allowed' : 'not-found',
    })
  } finally {
    response.off('close', abort)
  }
}

/**
 * 启动 HTTP 服务。
 *
 * @param handlers - 只读快照与计算入口
 * @returns 未监听的 Server，由调用方 listen/close
 */
export function createHttpServer(handlers: HttpHandlers): Server {
  return createServer((request, response) => {
    void route(handlers, request, response).catch((error: unknown) => fail(response, error))
  })
}
