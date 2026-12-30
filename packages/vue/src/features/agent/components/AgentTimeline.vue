<!-- 时间线：官方条目流原样渲染，只补更早/缺失占位与流式回答。 -->
<template>
  <main
    ref="scroller"
    class="timeline"
    :class="{ 'timeline--floating-context': floatingContext }"
    :aria-label="text.timeline"
    @scroll.passive="updateAutoScroll"
  >
    <div class="timeline__body" :class="{ 'timeline__body--empty': empty }">
      <AgentTimelineEmptyState
        v-if="empty"
        :locale="locale"
        @prompt="emit('prompt', $event)"
      />

      <template v-for="item in markers" :key="item.key">
        <BaseButton
          v-if="item.kind === 'earlier'"
          class="timeline__more"
          @click="emit('loadEarlier')"
        >
          {{ text.loadEarlier }}
        </BaseButton>
        <BaseButton
          v-else
          class="timeline__more"
          @click="emit('fillGap', item.after, item.upTo)"
        >
          {{ text.fillGap }}
        </BaseButton>
      </template>

      <template v-for="row in rows" :key="row.entry.id">
        <AgentUserEntry
          v-if="row.kind === 'user'"
          :entry="row.entry"
          :locale="locale"
          :actions-disabled="actionsDisabled"
          :can-attach-images="canAttachImages"
          :edit-action="editMessage"
        />
        <AgentAssistantEntry
          v-else
          :entry="row.entry"
          :locale="locale"
          :collapse-reasoning="collapseReasoning"
          :citations="index.citations"
          :results="index.toolResults"
          :slots="liveTools"
          :questions="questions"
          :retry-entry-id="row.retryEntryId"
          :actions-disabled="actionsDisabled"
          @retry="emit('retry', $event)"
          @answer="(questionId, answer) => emit('answer', questionId, answer)"
          @cancel="(questionId) => emit('cancel', questionId)"
        />
      </template>

      <AgentAnswerBlocks
        v-if="liveAnswer"
        :blocks="liveAnswer.blocks"
        :citations="index.citations"
        :results="index.toolResults"
        :slots="liveTools"
        :questions="questions"
        :streaming="true"
        :collapse-reasoning="collapseReasoning"
        :locale="locale"
        @answer="(questionId, answer) => emit('answer', questionId, answer)"
        @cancel="(questionId) => emit('cancel', questionId)"
      />

      <AgentRunFailureNotice
        :run-failure="runFailure"
        :locale="locale"
        @resume="emit('resume')"
        @configure="emit('configure')"
      />
    </div>
  </main>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { computed, nextTick, ref, watch } from 'vue'
  import type {
    AgentTranscriptView,
    EntryId,
    EntryRecord,
    QuestionAnswerView,
    QuestionView,
  } from '../agent-contracts.js'
  import { type AgentLocale, getAgentCopy } from '../agent-copy/index.js'
  import type { EditMessageAction } from '../message-edit/types.js'
  import type {
    LiveAnswerView,
    LiveToolView,
    RunFailureView,
  } from '../workspace/impl/agent-live.js'
  import AgentAnswerBlocks from './AgentAnswerBlocks.vue'
  import AgentAssistantEntry from './AgentAssistantEntry.vue'
  import AgentRunFailureNotice from './AgentRunFailureNotice.vue'
  import AgentTimelineEmptyState from './AgentTimelineEmptyState.vue'
  import AgentUserEntry from './AgentUserEntry.vue'
  import { indexTranscript, isAssistantEntry, isUserEntry } from './impl/use-agent-transcript.js'

  /** 距底部超过该像素值即视为用户已离开最新消息。 */
  const AUTO_SCROLL_AWAY_PX = 48

  /** 条目流中的更早/缺失占位。 */
  type TimelineMarker =
    | { readonly key: string; readonly kind: 'earlier' }
    | {
        readonly key: string
        readonly kind: 'gap'
        readonly after: EntryId
        readonly upTo: EntryId
      }

  /** 一行可渲染条目：用户输入交给编辑组件，助手回答交给块渲染组件。 */
  type TimelineRow = {
    readonly entry: EntryRecord
    readonly kind: 'user' | 'assistant'
    readonly retryEntryId?: EntryId
  }

  const props = defineProps<{
    transcript: AgentTranscriptView | null
    liveAnswer?: LiveAnswerView
    liveTools: ReadonlyMap<string, LiveToolView>
    questions: readonly QuestionView[]
    runFailure?: RunFailureView
    collapseReasoning: boolean
    locale: AgentLocale
    editMessage?: EditMessageAction
    canAttachImages: boolean
    actionsDisabled: boolean
    /** 底部悬浮着上下文胶囊时预留同高的尾部空间，滚到底的最后一条不被盖住。 */
    floatingContext?: boolean
  }>()
  const emit = defineEmits<{
    prompt: [prompt: string]
    answer: [questionId: string, answer: QuestionAnswerView]
    cancel: [questionId: string]
    retry: [entryId: EntryId]
    resume: []
    configure: []
    loadEarlier: []
    fillGap: [after: EntryId, upTo: EntryId]
  }>()

  const text = computed(() => getAgentCopy(props.locale))
  const scroller = ref<HTMLElement | null>(null)
  let shouldAutoScroll = true

  const items = computed(() => props.transcript?.items ?? [])
  const index = computed(() => indexTranscript(items.value))

  /** 更早与缺失占位，按官方条目流顺序展示。 */
  const markers = computed<TimelineMarker[]>(() => {
    const rows: TimelineMarker[] = []
    items.value.forEach((item, position) => {
      if (item.kind === 'entry') return
      if (item.kind === 'earlier') {
        rows.push({ key: `earlier:${position}`, kind: 'earlier' })
        return
      }
      rows.push({
        key: `gap:${item.after}:${item.upTo}`,
        kind: 'gap',
        after: item.after,
        upTo: item.upTo,
      })
    })
    return rows
  })

  /** 可渲染条目：用户输入与助手回答，其余官方记录不进入界面。 */
  const rows = computed<TimelineRow[]>(() =>
    items.value.flatMap((item) => {
      if (item.kind !== 'entry') return []
      const kind = isUserEntry(item.entry)
        ? ('user' as const)
        : isAssistantEntry(item.entry)
          ? ('assistant' as const)
          : undefined
      if (kind === undefined) return []
      const retryEntryId =
        item.entry.id === index.value.finalAssistantId
          ? index.value.retryTargets.get(item.entry.id)
          : undefined
      return [{ entry: item.entry, kind, ...(retryEntryId === undefined ? {} : { retryEntryId }) }]
    }),
  )

  /** 没有任何可渲染内容即为空态；空态需要撑满滚动视口才能垂直居中。 */
  const empty = computed(() => rows.value.length === 0 && !props.liveAnswer)

  /** 用户离开底部后保留当前阅读位置，直到主动滚回消息末尾。 */
  function updateAutoScroll(): void {
    const element = scroller.value
    if (!element) return
    shouldAutoScroll =
      element.scrollHeight - element.scrollTop - element.clientHeight <= AUTO_SCROLL_AWAY_PX
  }

  // 条目数量、流式正文长度、待答提问与运行失败变化时按需推进到底部。
  watch(
    () => [
      rows.value.length,
      props.liveAnswer?.blocks.length,
      props.questions.length,
      props.runFailure,
    ],
    async () => {
      await nextTick()
      if (!shouldAutoScroll) return
      const element = scroller.value
      if (element) element.scrollTop = element.scrollHeight
    },
  )
</script>

<style scoped>
  .timeline {
    min-height: 0;
    overflow-y: auto;
    /* 时间线只有纵向滚动；横向溢出由内容自己换行或内部滚动处理。 */
    overflow-x: hidden;
    background: var(--klc-color-ui-surround-background);
  }

  /* 单列零最小宽度：任何行都无法靠内容宽度撑开列。 */
  .timeline__body {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    padding: var(--klc-space-12, 12px) var(--agent-gutter, 12px) var(--klc-space-16, 16px);
  }

  .timeline__body > * {
    min-width: 0;
  }

  /* 空态独占滚动视口：单行网格拉伸到整屏，由空态自身把内容居中。 */
  .timeline__body--empty {
    min-height: 100%;
  }

  /* 悬浮的上下文胶囊压在视口底部：尾部预留 = 基础留白 + 胶囊条实际高度，
     高度由共享变量推导，不再写死 60px。 */
  .timeline--floating-context .timeline__body {
    padding-bottom: calc(
      var(--klc-space-16, 16px) + var(--agent-chip-height, 26px) + 2 * var(--agent-bar-pad, 8px)
    );
  }

  /* 间距只有这一个来源：条目之间与条目内部块之间同为 8px。 */
  .timeline__body > * + * {
    margin-top: var(--klc-space-8);
  }

  /* 用户消息是唯一的角色分隔，额外加一段上间距。 */
  .timeline__body > .agent-entry--user {
    margin-top: var(--klc-space-12, 12px);
  }

  .timeline__body > .agent-entry--user:first-child {
    margin-top: 0;
  }

  .timeline__more {
    justify-self: center;
    --base-button-height: auto;
    --base-button-inline-padding: var(--klc-space-12, 12px);
    --base-button-padding-block: var(--klc-space-4, 4px);
    --base-button-radius: var(--klc-radius-full, 9999px);
    --base-button-background: var(--klc-color-ui-card);
    --base-button-color: var(--klc-color-ui-muted);
    --base-button-font-size: var(--klc-text-12-font-size, 12px);
    --base-button-underline: none;
    --base-button-border-color: var(--klc-color-ui-border);
  }
</style>
