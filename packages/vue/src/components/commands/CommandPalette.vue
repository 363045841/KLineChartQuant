<!--
  ⌘K 命令面板：检索并执行命令注册表中的命令。
  外观沿用商品选择弹窗（BaseModal + SearchField + 列表），支持方向键与 Enter。
-->
<template>
  <BaseModal
    class="command-palette-dialog"
    :open="open"
    @update:open="emit('update:open', $event)"
    title="命令面板"
    width="min(94vw, 560px)"
    body="list"
    :presentation="layout === 'compact' ? 'fullscreen' : 'dialog'"
    :data-dialog-layout="layout"
  >
    <div class="command-palette" @keydown="onKeydown">
      <SearchField
        ref="searchBar"
        class="command-palette__search"
        v-model="query"
        variant="flush"
        placeholder="搜索命令…"
        aria-label="搜索命令"
      >
        <template #actions>
        <slot name="search-actions">
          <BaseTooltip content="快捷键设置" placement="bottom">
            <BaseButton variant="ghost" size="icon-xs" :aria-label="'快捷键设置'" @click="openShortcutSettings">
              <IconTablerKeyboard aria-hidden="true" />
            </BaseButton>
          </BaseTooltip>
        </slot>
        </template>
      </SearchField>
      <div
        class="command-palette__list"
        role="listbox"
        aria-label="命令列表"
        @pointermove="keyboardNavigation = false"
        @pointerover="onPointerOver"
        @pointerleave="hide"
        @focusin="onFocusIn"
        @focusout="hide"
      >
        <SlidingHighlight ref="highlight" class="command-palette__highlight" />
        <BaseEmptyState v-if="results.length === 0" size="compact" class="modal-list-item">
          没有匹配的命令
        </BaseEmptyState>
        <button
          v-for="(row, index) in results"
          :key="row.command.id"
          type="button"
          class="command-palette__item modal-list-row"
          :class="{
            'is-active': keyboardNavigation && index === activeIndex,
            'is-disabled': !row.available,
          }"
          :disabled="!row.available"
          role="option"
          :aria-selected="index === activeIndex"
          @mousemove="activeIndex = index"
          @click="run(row)"
        >
          <span class="list-text">
            <span class="command-palette__title">{{ row.command.title.zh }}</span>
            <span class="command-palette__desc">{{ row.command.title.en }}</span>
          </span>
          <ShortcutKeys
            :shortcut="shortcutOf(row.command)"
            aria-label="快捷键"
          />
        </button>
      </div>
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/list-text.css'
  import '@vue-src/components/common/dialog/modal-list.css'

  import {
    type CommandDef,
    type CommandMatch,
    type CommandRegistry,
    primaryShortcut,
  } from '@363045841yyt/klinechart-core'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import SearchField from '@vue-src/components/common/form/SearchField.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import ShortcutKeys from '@vue-src/components/common/ShortcutKeys.vue'
  import SlidingHighlight from '@vue-src/components/common/SlidingHighlight.vue'
  import { comboFromEvent } from '@vue-src/composables/commands/keyCombo.js'
  import { injectCommands, useCommandList } from '@vue-src/composables/commands/useCommands.js'
  import { useSlidingHighlight } from '@vue-src/composables/ui/useSlidingHighlight.js'
  import { useOrProvideLayoutMode } from '@vue-src/features/layout/index.js'
  import { IconKeyboard as IconTablerKeyboard } from '@vue-src/icons/index.js'
  import { computed, nextTick, ref, useTemplateRef, watch } from 'vue'

  const props = withDefaults(
    defineProps<{
      open: boolean
      /** 命令注册表；省略时注入最近图表的注册表。 */
      registry?: CommandRegistry | null
    }>(),
    { registry: undefined },
  )
  const emit = defineEmits<{
    (event: 'openShortcuts'): void
    (event: 'update:open', value: boolean): void
  }>()
  const registry = props.registry === undefined ? injectCommands() : props.registry
  const { mode: layout } = useOrProvideLayoutMode()
  const commands = useCommandList(registry)
  const query = ref('')
  const activeIndex = ref(-1)
  const keyboardNavigation = ref(false)
  const searchBar = useTemplateRef<InstanceType<typeof SearchField>>('searchBar')

  const highlight = useTemplateRef<InstanceType<typeof SlidingHighlight>>('highlight')
  const { onPointerOver, onFocusIn, hide } = useSlidingHighlight(highlight, (target) =>
    target.closest<HTMLElement>('.command-palette__item'),
  )

  /** 当前查询下的命令结果（已按得分排序）。 */
  const results = computed<ReadonlyArray<CommandMatch>>(() => {
    void commands.value // 订阅命令列表变化，注册/注销时刷新
    return registry ? registry.search(query.value) : []
  })

  watch(
    () => props.open,
    (isOpen) => {
      if (!isOpen) return
      query.value = ''
      activeIndex.value = -1
      keyboardNavigation.value = false
      void nextTick(() => requestAnimationFrame(() => searchBar.value?.focus()))
    },
  )

  watch(results, () => {
    activeIndex.value = -1
    keyboardNavigation.value = false
  })

  /** 命令首个快捷键的平台化展示，无快捷键返回 null。 */
  function shortcutOf(command: CommandDef): string | null {
    const combo = primaryShortcut(command)
    return combo && registry ? registry.formatShortcut(combo) : null
  }

  /** 关闭面板。 */
  function close(): void {
    emit('update:open', false)
  }

  /** 请求打开快捷键设置；由宿主替换当前命令面板层，避免后退与前进竞态。 */
  function openShortcutSettings(): void {
    emit('openShortcuts')
  }

  /** 先关闭面板再执行命令，使命令打开的弹窗能获得焦点；不可用的命令不执行。 */
  function run(row: CommandMatch): void {
    if (!row.available) return
    close()
    void registry?.execute(row.command.id)
  }

  /** 面板内键盘处理：搜索框里的组合键优先，其次才是列表导航。 */
  function onKeydown(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) {
      // 面板搜索期间拦截事件冒泡，避免 Ctrl+Z / Ctrl+K 等误触发图表命令。
      if (event.key !== 'Escape') event.stopPropagation()
      if (captureSearchCombo(event)) return
    }
    moveActive(event)
  }

  /** 搜索框内按下组合键时，格式化后填入查询；处理成功返回 true。 */
  function captureSearchCombo(event: KeyboardEvent): boolean {
    if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) return false
    const combo = comboFromEvent(event)
    if (!combo) return false
    event.preventDefault()
    query.value = registry?.formatShortcut(combo) ?? combo
    activeIndex.value = -1
    keyboardNavigation.value = false
    return true
  }

  /** 方向键移动高亮，Enter 执行当前项。 */
  function moveActive(event: KeyboardEvent): void {
    const total = results.value.length
    if (total === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      keyboardNavigation.value = true
      activeIndex.value = activeIndex.value < 0 ? 0 : (activeIndex.value + 1) % total
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      keyboardNavigation.value = true
      activeIndex.value =
        activeIndex.value < 0 ? total - 1 : (activeIndex.value - 1 + total) % total
    } else if (event.key === 'Enter') {
      const row = results.value[activeIndex.value]
      if (!row) return
      event.preventDefault()
      run(row)
    }
  }
</script>

<style scoped>
  .command-palette {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
  }

  .command-palette__list {
    /* 滑动高亮的定位上下文；列表本身就是滚动容器，块随内容一起滚动。 */
    position: relative;
    display: flex;
    flex-direction: column;
    max-height: 480px;
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* 通栏行上下紧邻，高亮块保持直角贴边。 */
  .command-palette__highlight {
    --sliding-highlight-radius: 0;
  }

  .command-palette__item {
    /* 文字压在滑动高亮块之上；悬停底色由块统一提供。 */
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin: 0;
    padding-block: 10px;
    border: 0;
    border-bottom: 1px solid var(--klc-color-ui-border);
    background: transparent;
    color: var(--klc-color-ui-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
    flex-shrink: 0;
  }

  /* 键盘高亮是常驻选中态，与指针悬停的滑动块分开取色。 */
  .command-palette__item.is-active {
    background: var(--klc-color-ui-selected);
  }

  .command-palette__item:disabled {
    cursor: default;
  }

  .command-palette__item.is-disabled .command-palette__title,
  .command-palette__item.is-disabled .command-palette__desc {
    color: var(--klc-color-ui-muted);
  }

  .command-palette__item:last-child {
    border-bottom: 0;
  }

  .command-palette__title {
    font-size: 13px;
    line-height: 1.2;
    overflow-wrap: anywhere;
  }

  .command-palette__desc {
    font-size: 11px;
    line-height: 1.2;
    color: var(--klc-color-ui-muted);
    overflow-wrap: anywhere;
  }

  /* compact 全屏下列表占满剩余高度，搜索栏与列表组成唯一纵向滚动区。 */
  .command-palette-dialog[data-dialog-layout='compact'] {
    --base-modal-content-inset: var(--klc-space-12);
    --search-field-height: calc(var(--klc-space-40) + var(--klc-space-4));
  }

  .command-palette-dialog[data-dialog-layout='compact'] .command-palette__list {
    flex: 1;
    min-height: 0;
    max-height: none;
  }

  .command-palette-dialog[data-dialog-layout='compact'] .command-palette__item {
    min-height: var(--klc-density-touch, 44px);
    padding-block: var(--klc-space-8);
  }

  @media (max-height: 640px) {
    .command-palette__list {
      max-height: 320px;
    }
  }
</style>
