// 本文件把「向用户提问并等待答复」封装为 Agent 工具：等待期间用 Pi 原生 park 挂起，答复通过 signal 唤醒。
import { AGENT_RUNTIME_ERROR_CODES } from '@363045841yyt/klinechart-core'
import { defineSignal, type SignalKey } from '@earendil-works/pi-durable'
import {
  arr,
  bool,
  lit,
  map,
  obj,
  opt,
  type Static,
  str,
  union,
  unknown,
  unsafe,
} from '@earendil-works/pi-schema'

import type { AgentErrorView, QuestionAnswerView, QuestionOptionView } from '../contracts/ui.js'
import type {
  RuntimeToolDefinition,
  RuntimeToolInvocation,
  RuntimeToolResult,
} from '../pi/types.js'
import { toolFailureResult, toolFailureView } from './failure.js'

export const ASK_USER_TOOL_NAME = 'ask_user'
export const ASK_USER_TOOL_METADATA = {
  name: ASK_USER_TOOL_NAME,
  label: 'Ask question',
  description:
    'Ask the user a clarifying question in the Agent panel and wait for the answer before continuing. This is required whenever a tool result reports status "ambiguous": turn every candidate into one option, where value is the candidate\'s routing key (for example "tdx|SZSE|stock" from source + exchange + instrumentType), label is its display name, and description explains its source, exchange, and instrumentType. Every value must be unique; labels may repeat. Never answer on the user\'s behalf and never retry with a guessed candidate.',
} as const

const AskUserParameters = obj({
  question: str({ minLength: 1, maxLength: 2000 }),
  multiSelect: opt(bool()),
  options: arr(
    obj({
      value: str({ minLength: 1, maxLength: 200 }),
      label: str({ minLength: 1, maxLength: 200 }),
      description: opt(str({ minLength: 1, maxLength: 500 })),
    }),
    { minItems: 1, maxItems: 8 },
  ),
})

type AskUserInput = Static<typeof AskUserParameters>

/** 一次待展示的提问；option.value 同时是回传给模型的选择值。 */
export interface AskUserRequest {
  readonly prompt: string
  readonly options: readonly QuestionOptionView[]
  readonly multiSelect: boolean
}

/** 宿主提问所需的执行控制信息；questionId 同时是 Pi 信号 key 与页面提问 id。 */
export interface AskUserExecutionContext {
  readonly sessionId: string
  readonly toolCallId: string
  readonly questionId: string
}

/**
 * 提问的处置结果。
 *
 * 取消不是失败：用户主动放弃时工具正常返回 `cancelled`，模型据此停止追问；
 * 若按失败返回，模型会把「没人回答」当成需要重试的错误。
 */
export type AskUserOutcome =
  | { readonly status: 'answered'; readonly answer: QuestionAnswerView }
  | { readonly status: 'cancelled' }

/** 宿主提问通道：把提问送到页面，并在取消时撤销页面上的提问卡片。 */
export interface AskUserHost {
  /** 展示提问并等待答复或取消；Promise 的结算会被投递为 Pi 信号。 */
  request(request: AskUserRequest, context: AskUserExecutionContext): Promise<AskUserOutcome>
  /** 撤销尚未结算的提问；页面将其结算为 cancelled。 */
  dismiss(questionId: string): void
}

const AskUserFailureSchema = obj(
  {
    code: str(),
    message: str(),
    providerCode: opt(str()),
    raw: opt(str()),
    retryable: bool(),
    recommendedAction: opt(str()),
    details: opt(map(unknown())),
  },
  { open: true },
)

/** 答复信号：正常结果、用户取消与宿主侧失败统一由 Pi 信号投递。 */
const AskUserAnswerSchema = union([
  obj({ status: lit('answered'), selectedValues: arr(str()), note: opt(str()) }),
  obj({ status: lit('cancelled') }),
  obj({
    status: lit('failed'),
    failure: unsafe<AgentErrorView>(AskUserFailureSchema),
  }),
])

/** 一次提问答复的 Pi 信号类型；key 为规范化 questionId。 */
const AskUserAnswer = defineSignal({
  name: 'kq.ask_user.answer',
  version: 1,
  schema: AskUserAnswerSchema,
})

type AskUserAnswerValue = Static<typeof AskUserAnswerSchema>

/**
 * 构造一次提问的稳定标识。
 *
 * 同一 park 的唤醒与取消必须命中同一个 signal key 与页面提问 id，因此不依赖随机数。
 * @param invocation 本次工具调用的运行标识与工具调用标识。
 * @returns 提问标识。
 */
function askUserQuestionId(
  invocation: Pick<RuntimeToolInvocation, 'runId' | 'toolCallId'>,
): string {
  return `${invocation.runId}:${invocation.toolCallId}`
}

/** 把宿主答复转换为信号正文。 */
function outcomeSignal(outcome: AskUserOutcome): AskUserAnswerValue {
  if (outcome.status === 'cancelled') return { status: 'cancelled' }
  return {
    status: 'answered',
    selectedValues: [...outcome.answer.selectedValues],
    ...(outcome.answer.note ? { note: outcome.answer.note } : {}),
  }
}

/** 用户作答的模型可见结果；正文、摘要保持原有形状。 */
function answeredResult(selectedValues: readonly string[], note?: string): RuntimeToolResult {
  return {
    content: JSON.stringify({
      status: 'answered',
      selected: selectedValues,
      ...(note ? { note } : {}),
    }),
    summary: selectedValues.length
      ? `User selected: ${selectedValues.join(', ')}.`
      : 'User answered with free text.',
  }
}

/** 用户取消的模型可见结果。 */
function cancelledResult(): RuntimeToolResult {
  return {
    content: JSON.stringify({ status: 'cancelled' }),
    summary: 'User declined to answer.',
  }
}

/** 把唤醒后读到的信号转换为工具结果或失败信封。 */
function signalResult(value: AskUserAnswerValue): RuntimeToolResult {
  switch (value.status) {
    case 'answered':
      return answeredResult(value.selectedValues, value.note)
    case 'cancelled':
      return cancelledResult()
    case 'failed':
      return toolFailureResult(value.failure)
  }
}

/** 创建由 Pi park + signal 支撑的标准澄清工具；等待期间不占用工具执行调用。 */
export function createAskUserTool(host: AskUserHost): RuntimeToolDefinition {
  return {
    ...ASK_USER_TOOL_METADATA,
    parameters: AskUserParameters,
    effect: 'read',
    executionMode: 'sequential',
    // 这次调用没有可折叠的工具结果，宿主按提问卡片渲染。
    presentation: 'question',
    summarizeInput: (input) => (input as AskUserInput).question,
    async execute(input, context) {
      context.signal.throwIfAborted()
      const request = input as AskUserInput
      const questionId = askUserQuestionId(context)
      const state = await context.readSignal(AskUserAnswer, questionId)
      if (state?.kind === 'value') return signalResult(state.value)
      if (state?.kind === 'expired') {
        return toolFailureResult({
          code: AGENT_RUNTIME_ERROR_CODES.TOOL_ERROR,
          message: 'The ask_user answer is no longer available.',
          retryable: false,
        })
      }
      const signalKey: SignalKey<AskUserAnswerValue> = AskUserAnswer.key(questionId)
      const askRequest: AskUserRequest = {
        prompt: request.question,
        options: request.options,
        multiSelect: request.multiSelect ?? false,
      }
      void host
        .request(askRequest, {
          sessionId: context.sessionId,
          toolCallId: context.toolCallId,
          questionId,
        })
        .then(
          (outcome) => context.deliverSignal(AskUserAnswer, questionId, outcomeSignal(outcome)),
          (error: unknown) =>
            context.deliverSignal(AskUserAnswer, questionId, {
              status: 'failed',
              failure: toolFailureView(error),
            }),
        )
        // 任务中止后信号可能已关闭，结果由取消路径决定；这里只避免未处理的 Promise。
        .catch(() => undefined)
      return { kind: 'sleep', signals: [signalKey] }
    },
    async cancel(_input, context) {
      host.dismiss(askUserQuestionId(context))
    },
  }
}
