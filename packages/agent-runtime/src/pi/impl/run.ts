// 运行驱动：把一次运行的工具、模型与提示词写进官方 Conversation，并提交运行。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context'
import type { createModels } from '@earendil-works/pi-ai'
import {
  type Conversation,
  ConversationBusy,
  defineExtension,
  GenerationTask,
  type Harness,
  hook,
  type Registry,
  type Submission,
  type SubmissionDraft,
  type Tx,
} from '@earendil-works/pi-durable'
import { AgentRuntimeError } from '../../contracts/errors.js'
import { type AgentUserContent, KQ_USER_ENTRY_KIND } from '../../contracts/ui.js'
import type { AgentRunPlan, RuntimeToolDefinition } from '../types.js'
import { createModeSection } from './mode-section.js'
import { injectTurnContext } from './turn-context.js'

/** 官方运行时句柄：Harness、模型集合与工具 Registry 由宿主打开一次。 */
export interface DurableExecution {
  harness: Harness
  models: ReturnType<typeof createModels>
  registry: Registry
}

/** 一次运行的宿主输入。 */
export interface AgentRunInput {
  /** 运行标识，同时作为官方 submission 的 requestId。 */
  readonly runId: string
  /** 会话标识，供工具回调宿主交互使用。 */
  readonly sessionId: string
  /** 已完成校验与图片适配的用户消息内容。 */
  readonly content: AgentUserContent
}

/** 继续运行的宿主输入：官方 continue 不携带用户内容。 */
export type AgentContinueInput = Omit<AgentRunInput, 'content'>
/**
 * 按运行计划配置会话：注册会话扩展（工具与运行模式 section）、写入模型与系统提示词。
 * @param execution 官方运行时句柄。
 * @param conversation 目标会话。
 * @param plan 本次运行计划。
 * @param run 运行标识与会话标识，工具回调据此回报宿主。
 */
async function configureConversation(
  execution: DurableExecution,
  conversation: Conversation,
  plan: AgentRunPlan,
  run: Pick<AgentRunInput, 'runId' | 'sessionId'>,
): Promise<void> {
  const provider = plan.models.getProvider(plan.model.provider)
  if (!provider) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.PROVIDER_NOT_CONFIGURED,
      'The model Provider is missing.',
    )
  }
  // 每个会话使用独立 Provider 标识，模型目录由当前计划提供。
  const providerId = `${provider.id}:conversation:${conversation.id}`
  const model = { ...plan.model, provider: providerId }
  execution.models.setProvider({
    ...provider,
    id: providerId,
    getModels: () => [model],
    getAllModels: () => [model],
    streamSimple: (_streamModel, streamContext, options) =>
      provider.streamSimple(plan.model, streamContext, { ...options, ...plan.streamOptions }),
  })
  const extension = defineExtension({
    name: `kq.agent.${conversation.id}`,
    sections: [createModeSection(plan.mode)],
    hooks: [
      hook(GenerationTask, {
        beforeRequest(request) {
          const messages = injectTurnContext(request.messages, plan.turnContext)
          return messages === undefined ? undefined : { messages }
        },
      }),
    ],
    tools: plan.tools.map((definition: RuntimeToolDefinition) => {
      const cancel = definition.cancel
      return {
        name: definition.name,
        description: definition.description,
        parameters: definition.parameters,
        executionMode: definition.executionMode,
        // 中断后的工具不自动重放，避免改动图表状态被重复执行。
        replay: 'unsafe' as const,
        execute: async (args, api, context) => {
          const presentation = {
            label: definition.label,
            ...(definition.presentation === undefined
              ? {}
              : { presentation: definition.presentation }),
            inputSummary: definition.summarizeInput?.(args) ?? '',
          }
          await api.details(presentation, context)
          const result = await definition.execute(args, {
            sessionId: run.sessionId,
            runId: run.runId,
            toolCallId: api.callId,
            signal: context.abortSignal ?? new AbortController().signal,
            progress: (progress) => api.output(progress.label),
            readSignal: (token, key) => api.readSignal(token, key, context),
            deliverSignal: (token, key, value) =>
              execution.harness.signal(api.taskId, token, key, value, BACKGROUND_CONTEXT),
          })
          if ('kind' in result) return result
          return {
            output: [{ type: 'text' as const, text: result.content }],
            details: {
              ...presentation,
              summary: result.summary,
              ...(result.evidence === undefined ? {} : { evidence: result.evidence }),
              ...(result.citations === undefined ? {} : { citations: [...result.citations] }),
              ...(result.failure === undefined ? {} : { failure: result.failure }),
            },
            isError: result.failure !== undefined,
          }
        },
        ...(cancel === undefined
          ? {}
          : {
              cancel: async (args: unknown, api: { callId: string }) => {
                await cancel(args, {
                  sessionId: run.sessionId,
                  runId: run.runId,
                  toolCallId: api.callId,
                })
              },
            }),
      }
    }),
  })
  execution.registry.install(extension)
  await conversation.configure(
    {
      model: { provider: providerId, modelId: plan.model.id },
      thinkingLevel: plan.reasoningEffort === 'none' ? 'off' : (plan.reasoningEffort ?? 'low'),
      extensions: [extension],
      tools: extension.tools,
      instructions:
        plan.systemPrompt ?? 'You are the KLineChartQuant chart analyst. Use only supplied tools.',
    },
    BACKGROUND_CONTEXT,
  )
}

/** 把「会话忙」翻译成运行时错误，其余错误原样抛出。 */
function reportAgentBusy(error: unknown): never {
  if (error instanceof ConversationBusy) {
    throw new AgentRuntimeError(
      AGENT_RUNTIME_ERROR_CODES.RUN_ACTIVE,
      'The Agent session is still running.',
      {
        retryable: true,
        cause: error,
      },
    )
  }
  throw error
}

/**
 * 提交官方 submission，并把「会话忙」翻译成运行时错误。
 * @param conversation 目标会话。
 * @param draft 官方提交；新输入与 continue 共用这条提交路径。
 * @returns 官方提交句柄，调用方可用它等待运行结算。
 */
async function submitOrReportBusy(
  conversation: Conversation,
  draft: SubmissionDraft,
): Promise<Submission> {
  try {
    return await conversation.submit(draft, BACKGROUND_CONTEXT)
  } catch (error) {
    return reportAgentBusy(error)
  }
}

/**
 * 安装扩展、写入模型与提示词，然后提交用户输入。
 * `beforeAdmit` 与入队在同一个事务提交中落盘，失败时标题等状态一并回滚。
 * 提交失败（会话忙、模型缺失）直接抛出；运行结果由官方 `pi.live` 与条目记录表达。
 * @param execution 官方运行时句柄。
 * @param conversation 目标会话。
 * @param plan 本次运行计划。
 * @param input 运行标识、会话标识与用户输入。
 * @param beforeAdmit 可选事务内写入，在官方入队前执行。
 * @returns 官方提交句柄，调用方可用它等待运行结算。
 */
export async function submitAgentRun(
  execution: DurableExecution,
  conversation: Conversation,
  plan: AgentRunPlan,
  input: AgentRunInput,
  beforeAdmit?: (tx: Tx) => Promise<void>,
): Promise<Submission> {
  await configureConversation(execution, conversation, plan, input)
  try {
    const submissionId = await execution.harness.commit(async (tx) => {
      await beforeAdmit?.(tx)
      return conversation.admit(tx, {
        type: 'input',
        // 易变上下文由扩展的 beforeRequest hook 注入本次请求，会话历史只保留用户内容。
        content: [...input.content],
        requestId: input.runId,
        whenBusy: 'reject',
        entry: { kind: KQ_USER_ENTRY_KIND },
      })
    }, BACKGROUND_CONTEXT)
    const submission = await execution.harness.submission(submissionId, BACKGROUND_CONTEXT)
    if (!submission) {
      throw new AgentRuntimeError(
        AGENT_RUNTIME_ERROR_CODES.INTERNAL_ERROR,
        'The Agent submission could not be read after admission.',
      )
    }
    return submission
  } catch (error) {
    return reportAgentBusy(error)
  }
}

/**
 * 在会话现有上下文上继续运行：官方 continue 不追加用户消息，
 * 只让模型回答仍然欠着答案的上下文（例如上一次运行没有作答）。
 * @param execution 官方运行时句柄。
 * @param conversation 目标会话。
 * @param plan 本次运行计划。
 * @param input 运行标识与会话标识。
 * @returns 官方提交句柄，调用方可用它等待运行结算。
 */
export async function continueAgentRun(
  execution: DurableExecution,
  conversation: Conversation,
  plan: AgentRunPlan,
  input: AgentContinueInput,
): Promise<Submission> {
  await configureConversation(execution, conversation, plan, input)
  return submitOrReportBusy(conversation, { type: 'continue', requestId: input.runId })
}
