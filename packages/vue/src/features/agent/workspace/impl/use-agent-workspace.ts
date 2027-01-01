// 组装 Agent 工作区：订阅官方会话读取结果，只维护输入、偏好与宿主提问。

import { computed, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import {
  type AgentClient,
  type AgentContextItem,
  type AgentRunMode,
  type AgentSessionLease,
  type AgentUserContent,
  type AgentWorkspaceEvent,
  type EntryId,
  PROVIDER_REASONING_EFFORTS,
  type QuestionAnswerView,
  resolveModelInputModalities,
  resolveModelPreference,
} from '../../agent-contracts.js'
import { getAgentCopy } from '../../agent-copy/index.js'
import { toAgentErrorView } from '../../agent-error-view.js'
import { useUserContentDraft } from '../../user-content/impl/use-user-content-draft.js'
import { imagePartsOf } from '../../user-content/impl/user-content.js'
import type { AgentWorkspaceAvailability } from '../types.js'
import { isRunActive, readLiveAnswer, readLiveTools, readRunFailure } from './agent-live.js'
import { useAgentSettings } from './useAgentSettings.js'
import {
  activateSession,
  addQuestion,
  applyTranscript,
  createWorkspaceState,
  settleQuestion,
} from './workspace-state.js'

/** 组装 Agent 工作区的响应式状态与操作，并挂载 Bridge 事件订阅。 */
export function useAgentWorkspace(
  client: AgentClient,
  settings = useAgentSettings(() => client),
  configure?: () => void,
) {
  const state = shallowRef(createWorkspaceState())
  // 运行时可用性与单次运行错误分离：不可用时展示独立视图而不是时间线错误。
  const availability = ref<AgentWorkspaceAvailability>({ status: 'initializing' })
  // UI 与模型请求共享 Bridge 从 Core 投影的同一份上下文项。
  const contextItems = shallowRef<ReadonlyArray<AgentContextItem>>(client.getContextItems())
  const submitting = ref(false)
  const { mode, collapseReasoning, locale, provider: providerSettings } = settings
  const canAttachImages = computed(() => {
    const snapshot = providerSettings.snapshot
    const resolved = resolveModelPreference(snapshot?.providers ?? [], snapshot?.selectedModel)
    return resolved ? resolveModelInputModalities(resolved.model).includes('image') : false
  })
  const contentDraft = useUserContentDraft({
    copy: () => getAgentCopy(locale.value),
    canAttach: () => canAttachImages.value,
  })
  const draftParts = contentDraft.parts
  const draftContent = contentDraft.content
  const imageError = contentDraft.error
  settings.bind(client)
  let unsubscribe: (() => void) | undefined
  let unsubscribeContextItems: (() => void) | undefined
  /** 当前会话的观察租约；切换或卸载时释放，宿主据此回收订阅。 */
  let lease: AgentSessionLease | undefined
  let selectionGeneration = 0

  const docs = computed(() => state.value.transcript?.docs ?? {})
  const isRunning = computed(() => submitting.value || isRunActive(docs.value))
  const liveAnswer = computed(() => readLiveAnswer(docs.value))
  const liveTools = computed(() => readLiveTools(docs.value))
  const runFailure = computed(() => readRunFailure(docs.value))
  const providerReady = computed(() => providerSettings.ready)

  /** 处理 Bridge 事件：只接收会话读取结果与宿主交互。 */
  function project(event: AgentWorkspaceEvent): void {
    if (event.type === 'session.changed') {
      if (event.sessionId === state.value.activeSessionId) {
        state.value = applyTranscript(state.value, event.transcript)
      }
      return
    }
    // 关闭订阅只意味着不再跟随更新，对话内容仍然在读取结果里，不因此离开当前会话。
    if (event.type === 'session.closed') return
    if (event.type === 'sessions.changed') {
      state.value = { ...state.value, sessions: event.sessions }
      return
    }
    if (event.sessionId !== state.value.activeSessionId) return
    if (event.type === 'tool.question.required') {
      state.value = addQuestion(state.value, event.request)
      return
    }
    state.value = settleQuestion(state.value, event)
  }

  /** 打开会话；只接受最后一次选择的结果。 */
  async function openSession(sessionId: string): Promise<void> {
    const selection = ++selectionGeneration
    state.value = activateSession(state.value, sessionId)
    const next = await client.openSession(sessionId)
    if (selection !== selectionGeneration) {
      void next.release()
      return
    }
    const previous = lease
    lease = next
    state.value = applyTranscript(state.value, next.transcript)
    if (previous) void previous.release()
  }

  async function initialize(): Promise<void> {
    subscribeBridge()
    availability.value = { status: 'initializing' }
    try {
      const [sessions] = await Promise.all([client.listSessions(), providerSettings.load()])
      state.value = {
        ...state.value,
        sessions,
        activeSessionId: state.value.activeSessionId ?? sessions[0]?.id ?? null,
      }
      const sessionId = state.value.activeSessionId
      if (sessionId) await openSession(sessionId)
      availability.value = { status: 'ready' }
    } catch (error) {
      availability.value = {
        status: 'unavailable',
        error: toAgentErrorView(error),
      }
    }
  }

  /** 仅首次初始化时订阅桥接事件，重试不会叠加订阅。 */
  function subscribeBridge(): void {
    unsubscribe ??= client.subscribe(project)
    unsubscribeContextItems ??= client.subscribeContextItems((items) => {
      contextItems.value = items
    })
  }

  /** 运行时不可用时重试初始化；成功后工作区恢复可用。 */
  async function retryInitialize(): Promise<void> {
    if (availability.value.status === 'initializing') return
    await initialize()
  }

  async function createSession(): Promise<void> {
    const session = await client.createSession()
    await openSession(session.id)
  }

  /** 切换会话；打开失败落到可见的不可用态，而不是留下空白时间线。 */
  async function selectSession(sessionId: string): Promise<void> {
    try {
      await openSession(sessionId)
    } catch (error) {
      availability.value = {
        status: 'unavailable',
        error: toAgentErrorView(error),
      }
    }
  }

  /** 重命名指定会话；标题为空时忽略。 */
  async function renameSession(sessionId: string, title: string): Promise<void> {
    const nextTitle = title.trim()
    if (!nextTitle) return
    await client.renameSession(sessionId, nextTitle)
  }

  /** 删除指定会话；活动会话被删除时切换或重置工作区。 */
  async function deleteSession(sessionId: string): Promise<void> {
    await client.deleteSession(sessionId)
    // 宿主随删除一并丢弃该会话的租约，本地不再持有它。
    if (lease?.sessionId === sessionId) lease = undefined
    const sessions = state.value.sessions.filter((session) => session.id !== sessionId)
    if (state.value.activeSessionId !== sessionId) {
      state.value = { ...state.value, sessions }
      return
    }
    const nextSessionId = sessions[0]?.id ?? null
    state.value = { ...state.value, sessions }
    if (nextSessionId) {
      await openSession(nextSessionId)
      return
    }
    state.value = { ...createWorkspaceState(), sessions }
  }

  /** 用建议提示词替换草稿文本，保留已附加的图片 part。 */
  function setDraftPrompt(text: string): void {
    const next: AgentUserContent = [{ type: 'text', text }, ...imagePartsOf(draftParts.value)]
    contentDraft.replace(next)
  }

  /** 更新草稿中的指定文本 part。 */
  function updateDraftText(partIndex: number, text: string): void {
    contentDraft.updateText(partIndex, text)
  }

  /** 读取并追加图片 part；校验与错误反馈由共享内容草稿负责。 */
  async function addImages(files: readonly File[]): Promise<void> {
    await contentDraft.addFiles(files)
  }

  /** 移除草稿中的图片 part。 */
  function removeDraftPart(partIndex: number): void {
    contentDraft.removePart(partIndex)
  }

  async function send(): Promise<void> {
    const content = draftContent.value
    if (content.length === 0 || isRunning.value) return
    if (imagePartsOf(content).length > 0 && !canAttachImages.value) {
      return
    }
    if (!providerReady.value) {
      configure?.()
      return
    }
    let sessionId = state.value.activeSessionId
    if (!sessionId) {
      const session = await client.createSession()
      sessionId = session.id
      await openSession(sessionId)
    }
    contentDraft.clear()
    await submitRun(() => client.startRun({ sessionId, content, mode: mode.value }))
  }

  async function stop(): Promise<void> {
    const sessionId = state.value.activeSessionId
    if (sessionId) await client.cancelRun(sessionId)
  }

  /** 重新生成：Bridge 会在该输入之前创建分支并返回新的会话标识。 */
  async function retry(entryId: EntryId): Promise<void> {
    const sessionId = state.value.activeSessionId
    if (!sessionId || isRunning.value) return
    const started = await submitRun(() => client.retryRun({ sessionId, entryId, mode: mode.value }))
    await openSession(started.sessionId)
  }

  /** 继续运行：官方 continue 不追加用户消息，也不切换分支。 */
  async function resume(): Promise<void> {
    const sessionId = state.value.activeSessionId
    if (!sessionId || isRunning.value) return
    await submitRun(() => client.continueRun({ sessionId, mode: mode.value }))
  }

  /** 编辑重发：只接受当前读取结果中的用户条目。 */
  async function editMessage(entryId: EntryId, content: AgentUserContent): Promise<void> {
    const sessionId = state.value.activeSessionId
    if (!sessionId) throw new Error(getAgentCopy(locale.value).editUnavailable)
    if (isRunning.value) throw new Error(getAgentCopy(locale.value).editBusy)
    const started = await submitRun(() =>
      client.editMessage({ sessionId, entryId, content, mode: mode.value }),
    )
    await openSession(started.sessionId)
  }

  /** 加载更早的一页条目。 */
  async function loadEarlier(): Promise<void> {
    const sessionId = state.value.activeSessionId
    if (!sessionId) return
    state.value = applyTranscript(state.value, await client.loadEarlier(sessionId))
  }

  /** 补齐条目流中的缺失区间。 */
  async function fillGap(after: EntryId, upTo: EntryId): Promise<void> {
    const sessionId = state.value.activeSessionId
    if (!sessionId) return
    state.value = applyTranscript(state.value, await client.fillGap(sessionId, after, upTo))
  }

  /** 在官方读取结果到达前锁住提交入口，消除准备阶段的重复点击窗口。 */
  async function submitRun<T>(action: () => Promise<T>): Promise<T> {
    submitting.value = true
    try {
      return await action()
    } finally {
      submitting.value = false
    }
  }

  async function answerQuestion(questionId: string, answer: QuestionAnswerView): Promise<void> {
    await client.answerQuestion(questionId, answer)
  }

  /** 用户放弃这次提问；模型收到「用户未作答」。 */
  async function cancelQuestion(questionId: string): Promise<void> {
    await client.cancelQuestion(questionId)
  }

  function setMode(value: AgentRunMode): void {
    mode.value = value
  }

  /** 保存 Composer 中选择的全局模型，使后续运行使用其能力配置。 */
  async function setModel(providerId: string, modelId: string): Promise<void> {
    if (isRunning.value) return
    await providerSettings.selectModel(providerId, modelId)
  }

  /** 保存全局模型的思考强度。 */
  async function setReasoningEffort(value: string): Promise<void> {
    const effort = PROVIDER_REASONING_EFFORTS.find((candidate) => candidate === value)
    if (effort === undefined) return
    await providerSettings.setReasoningEffort(effort)
  }

  onMounted(initialize)
  onUnmounted(() => {
    selectionGeneration++
    void lease?.release()
    lease = undefined
    unsubscribe?.()
    unsubscribeContextItems?.()
  })

  return {
    state,
    availability,
    contextItems,
    draftParts,
    draftContent,
    imageError,
    canAttachImages,
    updateDraftText,
    setDraftPrompt,
    addImages,
    removeDraftPart,
    mode,
    providerSettings,
    locale,
    isRunning,
    collapseReasoning,
    liveAnswer,
    liveTools,
    runFailure,
    createSession,
    selectSession,
    renameSession,
    deleteSession,
    send,
    stop,
    retry,
    resume,
    retryInitialize,
    editMessage,
    loadEarlier,
    fillGap,
    answerQuestion,
    cancelQuestion,
    setMode,
    setModel,
    setReasoningEffort,
  }
}
