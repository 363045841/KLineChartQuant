<!-- 移动端布局面板：复用布局组合式状态与 ModalSheet/Navigator 分组列表。 -->
<template>
  <ModalSheet
    :open="open"
    label="同屏布局"
    @update:open="emit('update:open', $event)"
  >
    <template v-if="multiGrid">
      <section class="navigator-group">
        <h3 class="settings-group-title">同屏分屏</h3>
        <div class="mobile-layout__topologies" role="group" aria-label="同屏分屏宫格">
          <button
            v-for="option in MULTI_CHART_TOPOLOGIES"
            :key="option.id"
            type="button"
            class="mobile-layout__topology"
            :class="{ 'is-active': multiGrid.topology.value === option.id }"
            :aria-label="option.label"
            :aria-pressed="multiGrid.topology.value === option.id"
            @click="multiGrid.setTopology(option.id)"
          >
            <TopologyGlyph :topology="option.id" :width="18" :height="14" />
          </button>
        </div>
      </section>

      <section class="navigator-group">
        <h3 class="settings-group-title">多图联动</h3>
        <button
          v-for="item in SYNC_ITEMS"
          :key="item.id"
          type="button"
          class="navigator-item"
          :aria-pressed="multiGrid.sync.value[item.id] ? 'true' : undefined"
          @click="multiGrid.toggleSync(item.id)"
        >
          <component
            :is="item.icon"
            class="navigator-item__icon klc-icon--mono"
            aria-hidden="true"
          />
          <span class="navigator-item__label">{{ item.label }}</span>
          <IconCheck
            v-if="multiGrid.sync.value[item.id]"
            class="navigator-item__check klc-icon--mono"
            aria-hidden="true"
          />
        </button>
      </section>
    </template>

    <section v-if="actionItems.length > 0" class="navigator-group">
      <h3 class="settings-group-title">布局操作</h3>
      <button
        v-for="item in actionItems"
        :key="item.id"
        type="button"
        class="navigator-item"
        :disabled="item.disabled"
        :aria-pressed="item.id === LAYOUT_MENU.item.autosave ? autoSave : undefined"
        @click="selectAction(item.id)"
      >
        <component
          :is="actionIcon(item.id)"
          class="navigator-item__icon klc-icon--mono"
          aria-hidden="true"
        />
        <span class="navigator-item__label">{{ item.label }}</span>
        <IconCheck
          v-if="item.id === LAYOUT_MENU.item.autosave && autoSave"
          class="navigator-item__check klc-icon--mono"
          aria-hidden="true"
        />
      </button>
    </section>

    <section class="navigator-group">
      <h3 class="settings-group-title">布局列表</h3>
      <div v-for="item in layoutItems" :key="item.id" class="mobile-layout__row">
        <button
          type="button"
          class="navigator-item mobile-layout__select"
          :disabled="item.disabled"
          :aria-pressed="item.checked ? 'true' : undefined"
          @click="selectLayout(item.id)"
        >
          <component
            :is="IconLayoutGrid"
            class="navigator-item__icon klc-icon--mono"
            aria-hidden="true"
          />
          <span class="navigator-item__label">{{ item.label }}</span>
          <IconCheck
            v-if="item.checked"
            class="navigator-item__check klc-icon--mono"
            aria-hidden="true"
          />
        </button>
        <div class="mobile-layout__actions">
          <button
            type="button"
            class="mobile-layout__action"
            :disabled="busy"
            :aria-label="`复制 ${item.label}`"
            @click="openLayoutNaming('duplicate', item)"
          >
            <IconCopy aria-hidden="true" />
          </button>
          <button
            type="button"
            class="mobile-layout__action"
            :disabled="busy"
            :aria-label="`重命名 ${item.label}`"
            @click="openLayoutNaming('rename', item)"
          >
            <IconPencil aria-hidden="true" />
          </button>
          <button
            v-if="item.deletable"
            type="button"
            class="mobile-layout__action mobile-layout__action--danger"
            :disabled="busy"
            :aria-label="`删除 ${item.label}`"
            @click="remove(item.id)"
          >
            <IconTrash aria-hidden="true" />
          </button>
        </div>
      </div>
    </section>

    <p v-if="message" class="mobile-layout__message" role="alert">{{ message }}</p>
  </ModalSheet>

  <LayoutNameDialog
    :show="naming !== null"
    :title="namingTitle"
    :confirm-label="namingConfirmLabel"
    :initial-name="naming?.initialName ?? ''"
    :busy="busy"
    :error="namingError"
    @close="closeNaming"
    @submit="submitNaming"
  />
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import ModalSheet from '@vue-src/components/common/dialog/ModalSheet.vue'
  import LayoutNameDialog from '@vue-src/components/layout/LayoutNameDialog.vue'
  import TopologyGlyph from '@vue-src/components/layout/TopologyGlyph.vue'
  import { SYNC_ITEMS } from '@vue-src/components/layout/layoutMenuConfig.js'
  import { LAYOUT_MENU, useLayouts } from '@vue-src/composables/chart/useLayouts.js'
  import {
    MULTI_CHART_GRID_KEY,
    MULTI_CHART_TOPOLOGIES,
  } from '@vue-src/features/multi-chart/multiChartGrid.js'
  import {
    IconCheck,
    IconCopy,
    IconDeviceFloppy,
    IconLayoutGrid,
    IconPencil,
    IconPlus,
    IconTrash,
  } from '@vue-src/icons/index.js'
  import type { Component } from 'vue'
  import { computed, inject, toRef, watch } from 'vue'

  const props = defineProps<{
    open: boolean
    controller: ChartController | null
  }>()
  const emit = defineEmits<{ 'update:open': [open: boolean] }>()

  const multiGrid = inject(MULTI_CHART_GRID_KEY, null)
  const {
    groups,
    autoSave,
    busy,
    message,
    naming,
    namingTitle,
    namingConfirmLabel,
    namingError,
    refresh,
    onSelect,
    openCreate,
    openNaming,
    closeNaming,
    submitNaming,
    remove,
  } = useLayouts(toRef(props, 'controller'))

  // 布局列表由控制器异步提供；每次展开都读取真实归档，与桌面菜单共用同一套刷新入口。
  watch(
    () => props.open,
    (open) => {
      if (open) void refresh()
    },
    { immediate: true },
  )

  const findGroup = (id: string) => groups.value.find((group) => group.id === id)
  const actionItems = computed(() => [
    ...(findGroup(LAYOUT_MENU.group.actions)?.items ?? []),
    ...(findGroup(LAYOUT_MENU.group.create)?.items ?? []),
  ])
  const layoutItems = computed(() => findGroup(LAYOUT_MENU.group.layouts)?.items ?? [])

  /** 布局动作图标的唯一映射；行顺序由 useLayouts 分组决定。 */
  function actionIcon(id: string): Component {
    return id === LAYOUT_MENU.item.create ? IconPlus : IconDeviceFloppy
  }

  /** 保存/自动保存/新建动作交给 useLayouts，并在触发后收起面板。 */
  function selectAction(id: string): void {
    if (id === LAYOUT_MENU.item.create) {
      openCreate()
      emit('update:open', false)
      return
    }
    const groupId = findGroup(LAYOUT_MENU.group.actions) ? LAYOUT_MENU.group.actions : LAYOUT_MENU.group.create
    void onSelect(groupId, id)
    if (id === LAYOUT_MENU.item.save) emit('update:open', false)
  }

  /** 选择布局后应用并收起面板。 */
  function selectLayout(id: string): void {
    void onSelect(LAYOUT_MENU.group.layouts, id)
    emit('update:open', false)
  }

  /** 复制或重命名先关闭面板，避免两层模态叠放。 */
  function openLayoutNaming(mode: 'rename' | 'duplicate', item: { id: string; label: string }): void {
    openNaming(mode, { id: item.id, name: item.label })
    emit('update:open', false)
  }
</script>

<style scoped>
  .mobile-layout__topologies {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: var(--klc-space-4);
  }

  .mobile-layout__topology {
    display: grid;
    place-items: center;
    min-block-size: calc(var(--klc-density-touch) - var(--klc-space-8));
    padding: 0;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-sm);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .mobile-layout__topology.is-active {
    border-color: var(--klc-color-ui-accent);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 12%, transparent);
    color: var(--klc-color-ui-accent);
  }

  .mobile-layout__row {
    display: flex;
    align-items: center;
    gap: var(--klc-space-4);
  }

  .mobile-layout__select {
    flex: 1 1 auto;
    min-inline-size: 0;
  }

  .mobile-layout__actions {
    display: flex;
    flex: none;
    align-items: center;
    gap: var(--klc-space-2);
  }

  .mobile-layout__action {
    display: grid;
    place-items: center;
    inline-size: calc(var(--klc-density-default) + var(--klc-space-4));
    block-size: calc(var(--klc-density-default) + var(--klc-space-4));
    padding: 0;
    border: 0;
    border-radius: var(--klc-radius-md);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .mobile-layout__action:hover,
  .mobile-layout__action:focus-visible {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .mobile-layout__action--danger:hover,
  .mobile-layout__action--danger:focus-visible {
    color: var(--klc-color-ui-danger);
  }

  .mobile-layout__action:disabled {
    opacity: 0.5;
    cursor: default;
  }

  .mobile-layout__message {
    margin: 0;
    padding: var(--klc-space-8) var(--klc-space-12);
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
  }
</style>
