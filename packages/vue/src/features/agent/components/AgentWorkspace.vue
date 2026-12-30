<template>
  <section ref="workspace" class="agent-workspace" data-hover-feedback="off" :aria-label="text.agent">
    <AgentHeader
      :locale="locale"
      :sessions-open="sessionDrawerOpen"
      :available="available"
      :panel-side="panelSide"
      @create="handleCreateSession"
      @toggle-sessions="toggleSessionDrawer"
      @settings="openProviderSettings"
      @close="handleClosePanel"
    />

    <template v-if="available">
      <AgentSessionDrawer
        :show="sessionDrawerOpen"
        :sessions="state.sessions"
        :active-session-id="state.activeSessionId"
        :locale="locale"
        @close="closeSessionDrawer"
        @create="handleCreateSession"
        @select="handleSelectSession"
        @rename="renameSession"
        @delete="deleteSession"
      />

      <AgentTimeline
        :transcript="state.transcript"
        :live-answer="liveAnswer"
        :live-tools="liveTools"
        :questions="state.questions"
        :run-failure="runFailure"
        :collapse-reasoning="collapseReasoning"
        :locale="locale"
        :edit-message="editMessage"
        :can-attach-images="canAttachImages"
        :actions-disabled="isRunning"
        :floating-context="contextItems.length > 0"
        @prompt="draft = $event"
        @answer="answerQuestion"
        @cancel="cancelQuestion"
        @retry="retry"
        @resume="resume"
        @configure="openProviderSettings"
        @load-earlier="loadEarlier"
        @fill-gap="fillGap"
      />

      <div class="agent-workspace__composer">
        <!-- 胶囊浮在输入区上沿：不占时间线高度，随输入框增高一起上移。 -->
        <AgentContextBar
          v-if="contextItems.length > 0"
          class="agent-workspace__context"
          :context-items="contextItems"
          :locale="locale"
        />
        <AgentComposer
          v-model:draft="draft"
          :images="draftImages"
          :can-attach-images="canAttachImages"
          :image-error="imageError"
          :running="isRunning"
          :mode="mode"
          :snapshot="providerSettings.snapshot"
          :locale="locale"
          @add-images="addImages"
          @remove-image="removeImage"
          @send="send"
          @stop="stop"
          @mode-change="setMode"
          @model="setModel"
          @reasoning-effort="setReasoningEffort"
        />
      </div>
    </template>

    <p v-if="availability.status === 'initializing'" class="agent-workspace__initializing">
      {{ text.workspaceInitializing }}
    </p>

    <AgentUnavailableNotice
      v-else-if="availability.status === 'unavailable'"
      :error="availability.error"
      :locale="locale"
      @retry="retryInitialize"
    />

    <p class="sr-only" aria-live="polite" aria-atomic="true">{{ liveAnnouncement }}</p>

    <NavigatorDialog
      v-if="ownsSettingsDialog"
      class="settings-dialog settings-scope"
      :open="settingsOpen"
      :target="settingsTarget"
      @select="selectSettingsPage"
      @back="backSettingsPage"
      @close="closeSettingsDialog"
      :detail-header-title="detailHeaderTitle"
      :groups="settingsGroups"
      default-page="agent-provider"
      :title="text.settings"
      :back-label="text.settingsBack"
      :close-label="text.settingsClose"
      :search-placeholder="text.settingsSearchPlaceholder"
      :search-empty-label="text.noSettingsMatch"
    >
      <template #detail="{ page }">
        <AboutSettings v-if="page.id === 'about'" />
        <AgentSettingsPage v-else-if="activeAgentPage" :page="activeAgentPage" :settings="settings" />
      </template>
    </NavigatorDialog>
  </section>
</template>

<script setup lang="ts">
  import './agent-icon.css'

  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import type { NavigatorPageDescriptor } from '@vue-src/components/common/navigation/types.js'
  import AboutSettings from '@vue-src/components/settings/impl/AboutSettings.vue'
  import {
    agentSettingsGroups,
    createSettingsGroups,
    isAgentSettingsPageId,
  } from '@vue-src/components/settings/impl/settingsCatalog.js'
  import {
    hasSettingsHost,
    openSettings,
    useSettingsLayer,
  } from '@vue-src/components/settings/navigation/impl/settingsNavigation.js'
  import type { AgentSettingsPageId } from '@vue-src/components/settings/types.js'
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import { computed, inject, nextTick, onUnmounted, ref, watch } from 'vue'
  import type { SidePanelSide } from '../../side-panel/types.js'
  import type { AgentClient } from '../agent-contracts.js'
  import { getAgentCopy } from '../agent-copy/index.js'
  import { useAgentWorkspace } from '../workspace/impl/use-agent-workspace.js'
  import { AGENT_SETTINGS, useAgentSettings } from '../workspace/impl/useAgentSettings.js'
  import AgentComposer from './AgentComposer.vue'
  import AgentContextBar from './AgentContextBar.vue'
  import AgentHeader from './AgentHeader.vue'
  import AgentSessionDrawer from './AgentSessionDrawer.vue'
  import AgentSettingsPage from './AgentSettingsPage.vue'
  import AgentTimeline from './AgentTimeline.vue'
  import AgentUnavailableNotice from './AgentUnavailableNotice.vue'

  const props = withDefaults(defineProps<{ client: AgentClient; panelSide?: SidePanelSide }>(), {
    panelSide: 'right',
  })
  const emit = defineEmits<{ close: [] }>()

  const workspace = ref<HTMLElement | null>(null)
  const liveAnnouncement = ref('')
  let announcementTimer: ReturnType<typeof setTimeout> | undefined
  const ownsSettingsDialog = !hasSettingsHost()
  /** 设置详情头部显示当前页面标签。 */
  function detailHeaderTitle(page: NavigatorPageDescriptor): string {
    return page.label
  }
  const navigation = useOrProvideNavigationService()
  const sessionDrawerOpen = computed(() =>
    navigation.layers.value.some((layer) => layer.kind === 'agentSessions'),
  )
  const settings = inject(AGENT_SETTINGS, null) ?? useAgentSettings(() => props.client)
  const settingsGroups = computed(() =>
    createSettingsGroups({ agentGroups: agentSettingsGroups(getAgentCopy(settings.locale.value)) }),
  )
  const {
    isOpen: settingsOpen,
    target: settingsTarget,
    select: selectSettingsPage,
    back: backSettingsPage,
    close: closeSettingsDialog,
  } = useSettingsLayer()
  const activeAgentPage = computed<AgentSettingsPageId | null>(() => {
    if (!settingsOpen.value) return null
    const page = settingsTarget.value?.page ?? 'agent-provider'
    return isAgentSettingsPageId(page) ? page : null
  })

  const {
    state,
    availability,
    contextItems,
    draft,
    draftImages,
    imageError,
    canAttachImages,
    addImages,
    removeImage,
    providerSettings,
    locale,
    collapseReasoning,
    isRunning,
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
    mode,
    setMode,
    setModel,
    setReasoningEffort,
  } = useAgentWorkspace(props.client, settings, openProviderSettings)

  const text = computed(() => getAgentCopy(locale.value))
  const available = computed(() => availability.value.status === 'ready')

  /** 打开或关闭会话抽屉；打开状态由统一导航层栈派生。 */
  function toggleSessionDrawer(): void {
    if (sessionDrawerOpen.value) navigation.dismiss('agentSessions')
    else navigation.push({ kind: 'agentSessions' })
  }

  /** 关闭会话抽屉；仅当它仍打开时出栈。 */
  function closeSessionDrawer(): void {
    if (sessionDrawerOpen.value) navigation.dismiss('agentSessions')
  }

  // 新建会话后收起抽屉，让新对话立即可见。
  async function handleCreateSession(): Promise<void> {
    await createSession()
    closeSessionDrawer()
  }

  // 选中会话后收起抽屉。
  async function handleSelectSession(sessionId: string): Promise<void> {
    await selectSession(sessionId)
    closeSessionDrawer()
  }

  // 关闭整个 Agent 面板；父级面板层出栈时自动收起上方抽屉。
  function handleClosePanel(): void {
    emit('close')
  }

  function focusTarget(selector: string): void {
    void nextTick(() => workspace.value?.querySelector<HTMLElement>(selector)?.focus())
  }

  /** 延迟播报，连续变化时只保留最后一次。 */
  function announce(message: string): void {
    if (announcementTimer) clearTimeout(announcementTimer)
    announcementTimer = setTimeout(() => {
      liveAnnouncement.value = message
      announcementTimer = undefined
    }, 180)
  }

  /** 失败提示里的「打开模型设置」直接复用统一导航栈中的设置层。 */
  function openProviderSettings(): void {
    openSettings(navigation, { page: 'agent-provider' })
  }

  // 提问卡片内联在回答里，焦点与播报按同一条待答提问推进；
  // 失败提示自带 role 与焦点接管，这里不再重复播报。
  const pendingQuestion = computed(() =>
    state.value.questions.find((question) => question.status === 'pending'),
  )

  watch(
    () => pendingQuestion.value?.id,
    (questionId) => {
      if (!questionId) return
      announce(text.value.question.required)
      focusTarget('[data-focus="question"] button')
    },
  )

  watch(
    () => availability.value.status,
    (status) => {
      if (status === 'unavailable') focusTarget('[data-focus="availability"]')
    },
  )

  onUnmounted(() => {
    if (announcementTimer) clearTimeout(announcementTimer)
  })
</script>

<style scoped>
  .agent-workspace {
    /* Agent 面板只保留自己的圆角档位与共享几何；颜色一律直接消费全局 UI / Agent Token。
       共享几何集中在这里，避免同样的 12px / 26px 在多个组件里各写一遍。 */
    --agent-control-radius: var(--klc-radius-md, 8px);
    --agent-gutter: var(--klc-space-12, 12px);
    --agent-chip-height: 26px;
    --agent-bar-pad: var(--klc-space-8, 8px);
    /* 面板内的局部层叠：上下文条浮在输入区上，会话抽屉盖住整个面板。 */
    --agent-z-bar: 1;
    --agent-z-drawer: 10;
    /* 标题栏与会话抽屉的图标按钮档位：在这里声明一次，子组件继承，
       不再用「.agent-header, .agent-session-drawer」这种跨组件选择器去挂变量。 */
    --base-icon-button-size: var(--workbench-header-control-size, 30px);
    --base-icon-button-radius: var(--klc-radius-xs, 4px);
    --base-icon-button-color: var(--klc-color-ui-muted);

    height: 100%;
    min-width: 0;
    position: relative;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr) auto;
    overflow: hidden;
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-surround-background);
    letter-spacing: 0;
  }

  /* 输入区承载块：底部留白由它负责，输入框自身只留左右外边距。 */
  .agent-workspace__composer {
    position: relative;
    min-width: 0;
    padding-bottom: var(--agent-gutter);
  }

  /* 上下文胶囊悬浮在输入区上沿：宽度随内容收缩，右侧空白不属于这一层，
     时间线的滚动与拖拽仍归时间线自己，因此不需要 pointer-events 补丁。 */
  .agent-workspace__context {
    position: absolute;
    inset-inline-start: 0;
    bottom: 100%;
    z-index: var(--agent-z-bar);
    width: fit-content;
    max-width: 100%;
  }

  .agent-workspace__initializing {
    place-self: center;
    margin: 0;
    padding: var(--klc-space-24, 24px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .sr-only {
    width: 1px;
    height: 1px;
    position: absolute;
    overflow: clip;
    clip: rect(0 0 0 0);
    clip-path: inset(50%);
    white-space: nowrap;
  }
</style>
