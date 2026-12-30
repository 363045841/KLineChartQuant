import type { EntryId } from '@earendil-works/pi-durable'
import type { ImageProcessor } from '@earendil-works/pi-durable/tools'
import type {
  AgentRunContext,
  AgentRunMode,
  AgentSessionView,
  AgentTranscriptView,
  AgentUserContent,
  AgentWorkspaceEvent,
  ContinueRunInput,
  StartRunInput,
} from '../contracts/ui.js'
import type { AgentRunPlan } from '../pi/types.js'
import type { AgentSessionService } from '../sessions/session-service.js'
import type { TitleGenerator } from '../titles/types.js'

export interface RuntimeLogRecord {
  level: 'debug' | 'info' | 'warn' | 'error'
  event: string
  sessionId?: string
  runId?: string
  durationMs?: number
  fields?: Readonly<Record<string, unknown>>
}

export interface RuntimeLogSink {
  write(record: RuntimeLogRecord): void
}

/** 构造运行计划所需的宿主输入；运行标识由会话服务分配，continue 不携带用户内容。 */
export interface RunPlanInput {
  sessionId: string
  content?: AgentUserContent
  mode: AgentRunMode
  context?: AgentRunContext
}

/** 运行支持：只负责把一次输入构造成模型计划。 */
export interface RuntimeSupport {
  createPlan(input: RunPlanInput): Promise<AgentRunPlan> | AgentRunPlan
}

export interface AgentApplicationServiceOptions {
  sessions: AgentSessionService
  createPlan(input: RunPlanInput): Promise<AgentRunPlan> | AgentRunPlan
  /** 自动标题生成端口；首次运行回答完成后在后台调用。 */
  titleGenerator: TitleGenerator
  /** 宿主环境提供的图片处理器；用户图片在入库前由它按模型限制适配。 */
  imageProcessor: ImageProcessor
  now?: () => number
  logger?: RuntimeLogSink
}

export interface AgentApplicationApi {
  listSessions(): Promise<AgentSessionView[]>
  openSession(sessionId: string): Promise<AgentTranscriptView>
  loadEarlier(sessionId: string): Promise<AgentTranscriptView>
  createSession(): Promise<AgentSessionView>
  renameSession(sessionId: string, title: string): Promise<void>
  deleteSession(sessionId: string): Promise<void>
  startRun(input: StartRunInput): Promise<{ runId: string; sessionId: string }>
  cancelRun(sessionId: string): Promise<void>
  retryRun(input: {
    sessionId: string
    entryId: EntryId
    mode: AgentRunMode
    context?: AgentRunContext
  }): Promise<{ runId: string; sessionId: string }>
  continueRun(input: ContinueRunInput): Promise<{ runId: string; sessionId: string }>
  editMessage(input: {
    sessionId: string
    entryId: EntryId
    content: AgentUserContent
    mode: AgentRunMode
    context?: AgentRunContext
  }): Promise<{ runId: string; sessionId: string }>
  subscribe(listener: (event: AgentWorkspaceEvent) => void): () => void
}
