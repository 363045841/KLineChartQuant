<!--
  脚本编辑器宿主：弹窗与独立窗口共用同一套工作区绑定，只切换外层壳。
  弹窗使用 BaseModal，按共享 LayoutMode 在 compact 全屏与 wide 居中之间切换；独立窗口仅桌面使用。
-->
<template>
  <component :is="shell" v-bind="shellProps">
    <template v-if="showBack" #header-start>
      <BaseIconButton
        class="script-editor-host__back"
        label="返回文件列表"
        @click="emit('back')"
      >
        <IconArrowLeft aria-hidden="true" />
      </BaseIconButton>
    </template>
    <div
      ref="teleportHost"
      class="script-editor-host__body"
      :class="`script-editor-host__body--${mode}`"
      :data-script-layout="layout"
    >
      <ScriptEditorWorkspace
        :source="source"
        :tabs="tabs"
        :active-tab-id="activeTabId"
        @select-tab="emit('select-tab', $event)"
        @close-tab="emit('close-tab', $event)"
        @move-tab="(id, targetId) => emit('move-tab', id, targetId)"
        :kind="kind"
        :documents="documents"
        :folders="folders"
        :libraries="libraries"
        @tree-action="emit('tree-action', $event)"
        @open-script="emit('open-script', $event)"
        @refresh-documents="emit('refresh-documents')"
        :logs="logs"
        @clear-output="emit('clear-output')"
        :trusted="trusted"
        :identity="identity"
        :saving="saving"
        :executing="executing"
        @run="emit('run')"
        @add-to-chart="emit('add-to-chart')"
        :saved="saved"
        :error="error"
        :execution-error="executionError"
        :tree-error="treeError"
        :detachable="mode === 'dialog' && detachable"
        :returnable="mode === 'window'"
        :theme="theme"
        :layout="layout"
        :page="page"
        @update:source="emit('update:source', $event)"
        @update:trusted="emit('update:trusted', $event)"
        @open-window="emit('open-window')"
        @create-copy="emit('create-copy')"
        @save="emit('save')"
        @return="emit('return')"
      />
    </div>
  </component>
</template>

<script setup lang="ts">
  import type { LogEvent } from '@363045841yyt/klinechart-plot-contracts'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import type {
    ScriptEditorDocument,
    ScriptEditorFolder,
    ScriptEditorPage,
    ScriptEditorTab,
    ScriptIdentity,
    ScriptTreeAction,
  } from '@vue-src/composables/chart/scriptEditor/types.js'
  import { provideFullscreenTeleportTarget } from '@vue-src/composables/ui/useFullscreenTeleportTarget.js'
  import { useOrProvideLayoutMode, type LayoutMode } from '@vue-src/features/layout/index.js'
  import { IconArrowLeft } from '@vue-src/icons/index.js'
  import { computed, useTemplateRef } from 'vue'
  import ScriptEditorWorkspace from './ScriptEditorWorkspace.vue'

  const props = withDefaults(
    defineProps<{
      /** 弹窗外壳或独立窗口外壳。 */
      mode?: 'dialog' | 'window'
      /** 弹窗开关；独立窗口不使用。 */
      open?: boolean
      /** 当前编辑器页面阶段；compact 弹窗据此在文件列表与编辑页之间切换。 */
      page: ScriptEditorPage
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
      /** 最近一次保存是否成功。 */
      saved?: boolean
      /** 宿主保存校验的错误；与语言服务的错误在工作区内合并展示。 */
      error?: string | null
      /** 调试或添加到图表的失败；底部面板据此切换问题页。 */
      executionError?: string | null
      /** 文件树操作失败；展示在目录区域。 */
      treeError?: string | null
      /** 弹窗标题；独立窗口沿用页面标题。 */
      title?: string
      /** 弹窗是否提供「在新窗口打开」入口。 */
      detachable?: boolean
      /** 当前图表的有效主题，决定语法高亮配色。 */
      theme: 'light' | 'dark'
    }>(),
    {
      mode: 'dialog',
      open: false,
      title: '编辑脚本',
      kind: 'indicator',
      documents: () => [],
      folders: () => [],
      libraries: () => [],
      logs: () => [],
      error: null,
      executionError: null,
      treeError: null,
      detachable: false,
      saving: false,
      saved: false,
    },
  )

  const emit = defineEmits<{
    'select-tab': [id: string]
    'close-tab': [id: string]
    'move-tab': [id: string, targetId: string]
    'tree-action': [action: ScriptTreeAction]
    'open-script': [id: string]
    'refresh-documents': []
    'update:open': [value: boolean]
    'update:source': [value: string]
    'update:trusted': [value: boolean]
    save: []
    run: []
    'add-to-chart': []
    'open-window': []
    'create-copy': []
    'clear-output': []
    /** 关闭独立窗口并把编辑器交回标签页弹窗。 */
    return: []
    /** compact 编辑页返回文件列表。 */
    back: []
  }>()

  // 独立窗口由宿主页面承载，浮层 Teleport 到底部容器；弹窗模式交给 BaseModal 提供的
  // dialog 目标——若在这里提供目标，BaseModal 会把自身 dialog 插入自己的子节点。
  const teleportHost = useTemplateRef<HTMLElement>('teleportHost')
  if (props.mode === 'window') {
    provideFullscreenTeleportTarget(teleportHost)
  }

  const layoutService = props.mode === 'dialog' ? useOrProvideLayoutMode() : null
  /** 独立窗口是桌面能力，始终按双栏展示；弹窗复用工作台共享布局模式。 */
  const layout = computed<LayoutMode>(() => (layoutService ? layoutService.mode.value : 'wide'))
  const compact = computed(() => layout.value === 'compact')
  const showBack = computed(
    () => props.mode === 'dialog' && compact.value && props.page === 'editor',
  )
  const modalTitle = computed(() =>
    compact.value && props.page === 'files' ? '代码编辑器' : props.title,
  )

  const shell = computed(() => (props.mode === 'dialog' ? BaseModal : 'div'))
  const shellProps = computed(() =>
    props.mode === 'dialog'
      ? ({
          open: props.open,
          title: modalTitle.value,
          width: 'min(94vw, 1040px)',
          body: 'list',
          initialFocus: 'container',
          presentation: compact.value ? 'fullscreen' : 'dialog',
          style: {
            '--base-modal-max-height': '100dvh',
            '--base-modal-background': 'var(--klc-color-ui-surround-background)',
          },
          'onUpdate:open': (value: boolean) => emit('update:open', value),
        } satisfies InstanceType<typeof BaseModal>['$props'])
      : { class: 'script-editor-window', 'data-script-layout': 'wide' },
  )
</script>

<style scoped>
  .script-editor-host__body {
    display: flex;
    flex-direction: column;
    min-height: 0;
  }

  .script-editor-host__back {
    --base-icon-button-size: var(--klc-space-24);
    --base-icon-button-icon-size: var(--klc-space-16);
    --base-icon-button-hover-bg: transparent;
  }

  /* 宽屏弹窗内约束高度；compact 全屏由外层 flex 铺满。 */
  .script-editor-host__body--dialog {
    height: min(80dvh, 780px);
    max-height: calc(100dvh - 128px);
  }

  .script-editor-host__body--dialog[data-script-layout='compact'] {
    flex: 1 1 auto;
    height: auto;
    max-height: none;
  }

  /* 固定定位铺满窗口，不受新文档 <body> 默认外边距影响。 */
  .script-editor-window {
    position: fixed;
    inset: 0;
    display: flex;
    background: var(--klc-color-ui-surround-background);
    color: var(--klc-color-ui-text);
  }

  .script-editor-host__body--window {
    flex: 1;
  }
</style>
