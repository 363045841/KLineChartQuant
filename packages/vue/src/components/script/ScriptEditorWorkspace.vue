<!-- 脚本编辑器工作区：左侧操作栏、文件目录与标签编辑区，弹窗和独立窗口共用。 -->
<template>
  <div
    ref="workspaceRef"
    class="script-workspace"
    tabindex="-1"
    :data-script-layout="layout"
    :data-script-page="page"
    @keydown="onWorkspaceKeydown"
  >
    <aside class="script-workspace__activity" aria-label="编辑器操作">
      <div class="script-workspace__activity-actions">
        <button v-if="layout === 'wide'" type="button" class="script-workspace__icon-button" :class="{ 'is-active': explorerOpen }" :title="explorerOpen ? '收起文件目录' : '展开文件目录'" :aria-label="explorerOpen ? '收起文件目录' : '展开文件目录'" :aria-expanded="explorerOpen" @click="explorerOpen = !explorerOpen; emit('refresh-documents')">
          <IconTablerLayoutSidebar aria-hidden="true" />
        </button>
        <BaseTooltip content="搜索代码（Ctrl+F / ⌘F）" placement="right">
          <button type="button" class="script-workspace__icon-button" aria-label="搜索代码" :disabled="!activeTabId" @click="searchDocument"><IconTablerSearch aria-hidden="true" /></button>
        </BaseTooltip>
        <BaseTooltip :content="trusted ? '已信任：使用原生执行，点击取消' : '信任脚本可使用原生执行，跳过 QuickJS 层以提升计算速度'" placement="right">
          <button
            type="button"
            class="script-workspace__icon-button script-workspace__trust-button"
            :class="{ 'is-trusted': trusted }"
            :aria-label="trusted ? '取消信任脚本' : '信任脚本'"
            :aria-pressed="trusted"
            :disabled="!editable"
            @click="emit('update:trusted', !trusted)"
          >
            <IconTablerShield aria-hidden="true" />
            <IconTablerCheck v-if="trusted" class="script-workspace__trust-check" aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip v-if="detachable" content="在新窗口打开" placement="right">
          <button
            type="button"
            class="script-workspace__icon-button"
            aria-label="在新窗口打开"
            @click="emit('open-window')"
          >
            <IconTablerWindowMaximize aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip v-else-if="returnable" content="返回标签页" placement="right">
          <button
            type="button"
            class="script-workspace__icon-button"
            aria-label="返回标签页"
            @click="emit('return')"
          >
            <IconTablerWindowMaximize aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>
      <div class="script-workspace__activity-bottom">
        <BaseTooltip v-if="identity === 'user'" :content="saved ? '已保存' : '保存（Ctrl+S / ⌘S）'" placement="right">
          <button type="button" class="script-workspace__icon-button" :aria-label="saved ? '已保存' : '保存'" :disabled="saving" @click="emit('save')">
            <IconTablerCheck v-if="saved" aria-hidden="true" />
            <IconTablerDeviceFloppy v-else aria-hidden="true" />
          </button>
        </BaseTooltip>
        <LoadingSpinner v-if="languageLoading" :size="12" class="script-workspace__spinner" aria-label="语言服务加载中" />
      </div>
    </aside>
    <div class="script-workspace__body">
      <ScriptFileTree
        :documents="documents"
        :folders="folders"
        :tabs="tabs"
        :active-tab-id="activeTabId"
        :saving="saving"
        :executing="executing"
        :tree-error="treeError"
        :open="fileTreeOpen"
        @select-tab="emit('select-tab', $event)"
        @open-script="emit('open-script', $event)"
        @tree-action="emit('tree-action', $event)"
      />
      <div
        class="script-workspace__main"
        :inert="editorHidden ? true : undefined"
        :aria-hidden="editorHidden ? 'true' : undefined"
      >
        <ScriptTabsBar
          :id-prefix="workspaceId"
          :tabs="tabs"
          :active-tab-id="activeTabId"
          :kind="kind"
          :identity="identity"
          :saving="saving"
          @select-tab="emit('select-tab', $event)"
          @close-tab="emit('close-tab', $event)"
          @move-tab="(id, targetId) => emit('move-tab', id, targetId)"
          @create-copy="emit('create-copy')"
        >
          <div class="script-quick-actions" role="group" aria-label="脚本快捷操作">
            <BaseTooltip :content="executing === 'run' ? '运行中…' : '运行代码'" placement="bottom">
              <button type="button" class="script-workspace__icon-button" aria-label="运行代码" :disabled="!activeTabId || kind === 'library' || saving || !!executing" :aria-busy="executing === 'run'" @click="emit('run')"><LoadingSpinner v-if="executing === 'run'" :size="16" /><IconTablerPlayerPlay v-else aria-hidden="true" /></button>
            </BaseTooltip>
            <BaseTooltip content="添加到图表" placement="bottom">
              <button type="button" class="script-workspace__icon-button" aria-label="添加到图表" :disabled="!activeTabId || kind !== 'indicator' || saving || !!executing" :aria-busy="executing === 'add-to-chart'" @click="emit('add-to-chart')"><LoadingSpinner v-if="executing === 'add-to-chart'" :size="16" /><IconTablerPlus v-else aria-hidden="true" /></button>
            </BaseTooltip>
          </div>
        </ScriptTabsBar>
        <div v-show="activeTabId" :id="`${workspaceId}-code`" ref="editorHost" class="script-editor" role="tabpanel" :aria-labelledby="activeTabId ? `${workspaceId}-${activeTabId}` : undefined" aria-label="脚本代码" />
        <div v-if="!activeTabId" class="script-workspace__empty">从左侧打开文件，或用目录行右侧的 + 新建指标和库</div>
        <ScriptEditorPanels v-show="activeTabId" :logs="logs" :problems="problems" :editor-host="editorHost" :running="executing === 'run'" :document-error="documentError" :compact="layout === 'compact'" @clear="emit('clear-output')" @reveal-problem="revealProblem" />
      </div>
    </div>
    <ScriptContextMenu :model="scriptMenu" :theme="theme" />
  </div>
</template>

<script setup lang="ts">
  import type { LogEvent } from '@363045841yyt/klinechart-plot-contracts'
  import LoadingSpinner from '@vue-src/components/common/feedback/LoadingSpinner.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import type {
    ScriptEditorDocument,
    ScriptEditorFolder,
    ScriptEditorPage,
    ScriptEditorProblem,
    ScriptEditorTab,
    ScriptIdentity,
    ScriptTreeAction,
  } from '@vue-src/composables/chart/scriptEditor/types.js'
  import type { LayoutMode } from '@vue-src/features/layout/index.js'
  import { useCodeMirror } from '@vue-src/composables/chart/useCodeMirror.js'
  import {
    IconCheck as IconTablerCheck,
    IconDeviceFloppy as IconTablerDeviceFloppy,
    IconLayoutSidebar as IconTablerLayoutSidebar,
    IconPlayerPlay as IconTablerPlayerPlay,
    IconPlus as IconTablerPlus,
    IconSearch as IconTablerSearch,
    IconShield as IconTablerShield,
    IconWindowMaximize as IconTablerWindowMaximize,
  } from '@vue-src/icons/index.js'
  import { computed, nextTick, ref, useId, useTemplateRef, watch } from 'vue'
  import ScriptContextMenu from './ScriptContextMenu.vue'
  import ScriptEditorPanels from './ScriptEditorPanels.vue'
  import ScriptFileTree from './ScriptFileTree.vue'
  import ScriptTabsBar from './ScriptTabsBar.vue'

  const props = withDefaults(
    defineProps<{
      /** 当前脚本源码，变更通过 update:source 回传。 */
      source: string
      tabs: readonly ScriptEditorTab[]
      activeTabId: string | null
      kind?: 'indicator' | 'alert' | 'library'
      documents?: readonly ScriptEditorDocument[]
      folders?: readonly ScriptEditorFolder[]
      libraries?: readonly { name: string; source: string }[]
      logs?: readonly LogEvent[]
      trusted: boolean
      identity: ScriptIdentity
      saving?: boolean
      executing?: 'run' | 'add-to-chart' | null
      /** 最近一次保存是否成功；成功时保存按钮显示勾图标。 */
      saved?: boolean
      /** 宿主保存校验的错误；与语言服务的错误合并展示。 */
      error?: string | null
      /** 调试或添加到图表的失败；底部面板据此切换问题页。 */
      executionError?: string | null
      /** 文件树操作失败；只展示在目录区域。 */
      treeError?: string | null
      /** 是否提供「在新窗口打开」入口；已在独立窗口内时为 false。 */
      detachable?: boolean
      /** 当前图表的有效主题，决定语法高亮配色。 */
      theme: 'light' | 'dark'
      /** 独立窗口中显示「返回标签页」入口。 */
      returnable?: boolean
      /** 共享视口布局模式；compact 在文件列表与编辑页之间单页切换。 */
      layout: LayoutMode
      /** 当前页面阶段；compact 文件列表隐藏编辑区，编辑页隐藏文件树。 */
      page: ScriptEditorPage
    }>(),
    {
      kind: 'indicator',
      documents: () => [],
      folders: () => [],
      libraries: () => [],
      error: null,
      executionError: null,
      treeError: null,
      detachable: false,
      saving: false,
      saved: false,
      returnable: false,
      logs: () => [],
    },
  )

  const emit = defineEmits<{
    'select-tab': [id: string]
    'close-tab': [id: string]
    'move-tab': [id: string, targetId: string]
    'tree-action': [action: ScriptTreeAction]
    'open-script': [id: string]
    'refresh-documents': []
    'update:source': [value: string]
    'update:trusted': [value: boolean]
    save: []
    run: []
    'add-to-chart': []
    'open-window': []
    'create-copy': []
    'clear-output': []
    return: []
  }>()

  const workspaceRef = useTemplateRef<HTMLElement>('workspaceRef')
  const editorHost = useTemplateRef<HTMLElement>('editorHost')
  const workspaceId = useId()
  /** 目录展开是布局状态，与文件树内部搜索状态分开。 */
  const explorerOpen = ref(true)
  /** compact 下文件树只在文件列表页展开，编辑页由共享页面阶段收起。 */
  const fileTreeOpen = computed(() =>
    props.layout === 'wide' ? explorerOpen.value : props.page === 'files',
  )
  /** compact 文件列表页隐藏编辑区但保持挂载，避免销毁 CodeMirror 会话。 */
  const editorHidden = computed(() => props.layout === 'compact' && props.page === 'files')
  watch(
    () => [props.layout, props.page] as const,
    (next, previous) => {
      if (!previous || next[0] !== 'compact') return
      if (next[1] === previous[1]) return
      // 切换到新页面后把焦点从 inert 区域移交给页面容器，不聚焦输入框触发键盘。
      void nextTick(() => workspaceRef.value?.focus({ preventScroll: true }))
    },
  )
  const source = computed({
    get: () => props.source,
    set: (value) => emit('update:source', value),
  })
  const editable = computed(
    () => props.activeTabId !== null && props.identity === 'user' && !props.saving,
  )
  const { languageLoading, languageError, diagnostics, revealProblem, searchDocument, scriptMenu } =
    useCodeMirror(
      editorHost,
      source,
      (next) => emit('update:source', next),
      editable,
      computed(() => props.theme),
      computed(() => props.libraries),
      computed(() => props.activeTabId),
      computed(() => props.tabs.map((tab) => tab.id)),
    )
  const problems = computed<readonly ScriptEditorProblem[]>(() => [
    ...diagnostics.value,
    ...[languageError.value, props.error, props.executionError].flatMap((message) =>
      message ? [{ severity: 'error', message, location: null } satisfies ScriptEditorProblem] : [],
    ),
  ])
  /** 面板只按当前文档的失败展开；运行失败的优先级高于保存失败。 */
  const documentError = computed(() => props.executionError ?? props.error)
  /** 编辑器内 Ctrl/⌘+S 与工具栏保存共用同一提交入口。 */
  function onWorkspaceKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
      event.preventDefault()
      if (props.identity === 'user' && !props.saving) emit('save')
    }
  }
</script>

<style scoped>
  .script-workspace {
    display: flex;
    flex-direction: row;
    /* 工作区始终填满宿主：高度只由外层容器决定，宿主不再穿透改尺寸。 */
    flex: 1;
    min-height: 0;
    max-height: none;
    overflow: hidden;
    background: var(--klc-color-ui-surround-background);
  }
  .script-workspace:focus {
    outline: none;
  }
  .script-workspace__body { display: flex; flex: 1; min-width: 0; min-height: 0; overflow: hidden; }
  .script-workspace__main { display: flex; flex: 1; flex-direction: column; min-width: 0; min-height: 0; }
  .script-workspace__empty { display: grid; flex: 1; place-content: center; padding: var(--klc-space-16, 16px); color: var(--klc-color-ui-muted); text-align: center; }
  .script-quick-actions { display: flex; flex-shrink: 0; align-items: center; gap: var(--klc-space-4); padding: 0 var(--klc-space-4); }
  .script-quick-actions .script-workspace__icon-button { width: 24px; height: 24px; }
  .script-quick-actions .script-workspace__icon-button svg { width: 16px; height: 16px; }

  /* 操作栏固定在目录左侧，收起目录后仍保留全部入口。 */
  .script-workspace__activity {
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    width: 48px;
    min-height: 0;
    gap: var(--klc-space-8, 8px);
    padding-block: var(--klc-space-8, 8px);
    overflow-y: auto;
    background: var(--klc-color-ui-surround-background);
  }

  .script-workspace__activity-actions,
  .script-workspace__activity-bottom {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--klc-space-8, 8px);
  }

  .script-workspace__activity-bottom {
    margin-top: auto;
  }

  .script-workspace__spinner {
    color: var(--klc-color-ui-muted);
  }

  /* 信任按钮：盾牌为底，已信任时在右下角叠加小勾。 */
  .script-workspace__trust-button {
    position: relative;
  }

  .script-workspace__trust-button.is-trusted {
    color: var(--klc-brand-accent-text);
  }

  .script-workspace__icon-button .script-workspace__trust-check {
    position: absolute;
    right: 2px;
    bottom: 2px;
    width: 10px;
    height: 10px;
    padding: 1px;
    border-radius: 50%;
    background: var(--klc-color-ui-surround-background);
    color: var(--klc-brand-accent-text);
    box-sizing: content-box;
  }

  .script-workspace__icon-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    height: 32px;
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
    transition:
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .script-workspace__icon-button:hover,
  .script-workspace__icon-button.is-active {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .script-workspace__icon-button:focus-visible {
    outline: 2px solid var(--klc-color-ui-text);
    outline-offset: -2px;
  }

  .script-workspace__icon-button:disabled {
    opacity: 0.4;
    cursor: default;
    background: transparent;
    color: var(--klc-color-ui-muted);
  }

  .script-workspace__icon-button svg {
    width: 20px;
    height: 20px;
  }

  .script-editor {
    min-height: 0;
    flex: 1 1 auto;
    height: auto;
    max-height: none;
    background: var(--klc-color-ui-background);
    border-radius: var(--klc-radius-md, 8px) 0 0 var(--klc-radius-md, 8px);
    overflow: hidden;
  }

  /* ── compact 单页布局 ── 由共享 LayoutMode 驱动，集中归属工作区，不另建全局样式层。 */
  .script-workspace[data-script-layout='compact'] {
    flex-direction: column;
  }

  /* 文件列表页不显示活动栏；编辑页把活动栏折为顶部横向工具栏。 */
  .script-workspace[data-script-layout='compact'][data-script-page='files'] .script-workspace__activity {
    display: none;
  }

  .script-workspace[data-script-layout='compact'] .script-workspace__activity {
    flex: none;
    flex-direction: row;
    align-items: center;
    width: auto;
    min-height: var(--klc-density-touch);
    gap: var(--klc-space-4);
    padding: 0 var(--klc-space-4);
    border-bottom: 1px solid var(--klc-color-ui-border);
    overflow: visible;
  }

  .script-workspace[data-script-layout='compact'] .script-workspace__activity-actions,
  .script-workspace[data-script-layout='compact'] .script-workspace__activity-bottom {
    flex-direction: row;
    gap: var(--klc-space-4);
  }

  .script-workspace[data-script-layout='compact'] .script-workspace__activity-bottom {
    margin-top: 0;
    margin-inline-start: auto;
  }

  .script-workspace[data-script-layout='compact'] .script-workspace__icon-button {
    width: var(--klc-density-touch);
    height: var(--klc-density-touch);
  }

  /* 两页共用同一套组件树；单页模式下用 grid 叠放并按页面阶段 inert 隐藏。 */
  .script-workspace[data-script-layout='compact'] .script-workspace__body {
    display: grid;
    flex: 1;
    min-width: 0;
    min-height: 0;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: minmax(0, 1fr);
  }

  .script-workspace[data-script-layout='compact'] .script-workspace__body > * {
    grid-area: 1 / 1;
    min-width: 0;
    min-height: 0;
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-files) {
    width: 100%;
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-files.is-collapsed) {
    width: 0;
    opacity: 0;
    pointer-events: none;
  }

  .script-workspace[data-script-layout='compact'] .script-workspace__main {
    width: 100%;
    height: 100%;
  }

  .script-workspace[data-script-layout='compact'][data-script-page='files'] .script-workspace__main {
    visibility: hidden;
    opacity: 0;
    pointer-events: none;
  }

  /* 文件列表触控行与新建入口。 */
  .script-workspace[data-script-layout='compact'] :deep(.script-files__dir),
  .script-workspace[data-script-layout='compact'] :deep(.script-files__file) {
    min-height: var(--klc-density-touch);
    gap: var(--klc-space-8);
    padding-block: var(--klc-space-4);
    font-size: var(--klc-text-label-13-font-size, 13px);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-files__folder-add) {
    width: var(--klc-density-touch);
    height: var(--klc-density-touch);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-files__folder-add svg) {
    width: 18px;
    height: 18px;
  }

  /* 标签栏：去掉左偏移，关闭按钮在触屏上常驻并扩大点击区。 */
  .script-workspace[data-script-layout='compact'] :deep(.script-tabs) {
    min-height: var(--klc-density-touch);
    margin-left: 0;
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-tabs__item) {
    --script-tab-gutter: 44px;

    max-width: 60vw;
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-tabs__select),
  .script-workspace[data-script-layout='compact'] :deep(.script-tabs__close) {
    min-height: var(--klc-density-touch);
    font-size: var(--klc-text-label-13-font-size, 13px);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-tabs__close) {
    width: var(--script-tab-gutter);
    opacity: 1;
    pointer-events: auto;
  }

  .script-workspace[data-script-layout='compact']
    :deep(.script-quick-actions .script-workspace__icon-button) {
    width: var(--klc-density-touch);
    height: var(--klc-density-touch);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-tabs__confirmation) {
    right: var(--klc-space-4);
    max-width: calc(100% - 2 * var(--klc-space-4));
  }

  /* 编辑区去掉圆角，铺满剩余空间。 */
  .script-workspace[data-script-layout='compact'] .script-editor {
    border-radius: 0;
  }

  /* 输出面板：触控工具栏、加大拖动命中区，并把日志行压缩为时间隐藏的两列布局。 */
  .script-workspace[data-script-layout='compact'] :deep(.script-output__toolbar) {
    min-height: var(--klc-density-touch);
    padding: 0 var(--klc-space-12);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-output__resize-handle) {
    inset: calc(-1 * var(--klc-space-6, 6px)) 0 auto;
    height: var(--klc-space-12, 12px);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-output__content) {
    padding: var(--klc-space-8) var(--klc-space-12);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-output__entry) {
    grid-template-columns: 5ch 5ch minmax(0, 1fr);
  }

  .script-workspace[data-script-layout='compact'] :deep(.script-output__entry time) {
    display: none;
  }

  /* CodeMirror：保留语法高亮，收起折叠槽位并扩大触控搜索面板。 */
  .script-workspace[data-script-layout='compact'] .script-editor :deep(.cm-foldGutter) {
    display: none;
  }

  .script-workspace[data-script-layout='compact']
    .script-editor
    :deep(.cm-lineNumbers .cm-gutterElement) {
    min-width: 32px;
    padding: 0 var(--klc-space-4) 0 var(--klc-space-8);
  }

  .script-workspace[data-script-layout='compact'] .script-editor :deep(.cm-line) {
    padding: 0 var(--klc-space-12) 0 var(--klc-space-8);
  }

  .script-workspace[data-script-layout='compact'] .script-editor :deep(.cm-content) {
    padding: var(--klc-space-12) 0;
  }

  .script-workspace[data-script-layout='compact'] .script-editor :deep(.cm-panel.cm-search) {
    padding: var(--klc-space-8) 40px var(--klc-space-8) var(--klc-space-8);
  }

  .script-workspace[data-script-layout='compact']
    .script-editor
    :deep(.cm-panel.cm-search .cm-textfield),
  .script-workspace[data-script-layout='compact']
    .script-editor
    :deep(.cm-panel.cm-search .cm-button) {
    min-height: var(--klc-density-touch);
  }

  .script-workspace[data-script-layout='compact']
    .script-editor
    :deep(.cm-panel.cm-search .cm-textfield) {
    width: 100%;
  }
</style>
