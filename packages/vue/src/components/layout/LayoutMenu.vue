<!-- 布局管理菜单：触发器内嵌当前宫格拓扑几何图标，菜单内集成纯图标宫格选择器与四项多图联动开关。 -->
<template>
  <button v-bind="menu.buttonProps.value" type="button" class="control-button layout-trigger" :disabled="!controller">
    <svg class="layout-trigger__glyph" viewBox="0 0 18 14" aria-hidden="true">
      <rect v-if="activeTopology === '1x1'" x="1" y="1" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.35" />
      <template v-else-if="activeTopology === '1x2'">
        <rect x="1" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="9.8" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
      </template>
      <template v-else-if="activeTopology === '2x1'">
        <rect x="1" y="1" width="16" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="1" y="7.8" width="16" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
      </template>
      <template v-else-if="activeTopology === '1+2'">
        <rect x="1" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="9.8" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="9.8" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
      </template>
      <template v-else-if="activeTopology === '2x2'">
        <rect x="1" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="9.8" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="1" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
        <rect x="9.8" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
      </template>
      <template v-else-if="activeTopology === '2x3'">
        <rect x="1" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
        <rect x="6.75" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
        <rect x="12.5" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
        <rect x="1" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
        <rect x="6.75" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
        <rect x="12.5" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
      </template>
      <template v-else>
        <rect x="1" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="5.25" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="9.5" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="13.8" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="1" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="5.25" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="9.5" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
        <rect x="13.8" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
      </template>
    </svg>
    <span class="symbol-chip__code">
      {{ currentName }}{{ dirty ? ' *' : '' }}
    </span>
  </button>

  <MenuSurface
    v-bind="menu.menuProps.value"
    :label="currentName"
    :groups="mergedGroups"
    :message="message"
    empty-text="暂无布局"
    placement="bottom"
    semantics="dialog"
    keep-open-on-select
    @open="refresh"
    @select="handleSelect"
  >
    <template v-if="multiGrid" #header>
      <div class="layout-grid-picker" role="group" aria-label="同屏分屏宫格">
        <BaseTooltip
          v-for="opt in MULTI_CHART_TOPOLOGIES"
          :key="opt.id"
          :content="opt.label"
          placement="top"
        >
          <button
            type="button"
            class="layout-grid-btn"
            :class="{ 'is-active': multiGrid.topology.value === opt.id }"
            :aria-label="opt.label"
            :aria-pressed="multiGrid.topology.value === opt.id"
            @click.stop="multiGrid.setTopology(opt.id)"
          >
            <svg class="layout-grid-btn__icon" viewBox="0 0 18 14" aria-hidden="true">
              <rect v-if="opt.id === '1x1'" x="1" y="1" width="16" height="12" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.35" />
              <template v-else-if="opt.id === '1x2'">
                <rect x="1" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="9.8" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
              </template>
              <template v-else-if="opt.id === '2x1'">
                <rect x="1" y="1" width="16" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="1" y="7.8" width="16" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
              </template>
              <template v-else-if="opt.id === '1+2'">
                <rect x="1" y="1" width="7.2" height="12" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="9.8" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="9.8" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
              </template>
              <template v-else-if="opt.id === '2x2'">
                <rect x="1" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="9.8" y="1" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="1" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
                <rect x="9.8" y="7.8" width="7.2" height="5.2" rx="1" fill="none" stroke="currentColor" stroke-width="1.35" />
              </template>
              <template v-else-if="opt.id === '2x3'">
                <rect x="1" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="6.75" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="12.5" y="1" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="1" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="6.75" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
                <rect x="12.5" y="7.8" width="4.5" height="5.2" rx="0.8" fill="none" stroke="currentColor" stroke-width="1.2" />
              </template>
              <template v-else>
                <rect x="1" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="5.25" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="9.5" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="13.8" y="1" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="1" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="5.25" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="9.5" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
                <rect x="13.8" y="7.8" width="3.2" height="5.2" rx="0.6" fill="none" stroke="currentColor" stroke-width="1.15" />
              </template>
            </svg>
          </button>
        </BaseTooltip>
      </div>
    </template>

    <template #item="{ group, item, select }">
      <button
        type="button"
        :aria-pressed="rowPressed(group.id, item)"
        class="drop-menu__item-main"
        :disabled="item.disabled"
        @click="select"
      >
        <IconTarget v-if="group.id === SYNC_GROUP_ID && item.id === 'symbol'" aria-hidden="true" />
        <IconClock v-else-if="group.id === SYNC_GROUP_ID && item.id === 'interval'" aria-hidden="true" />
        <IconCrosshair v-else-if="group.id === SYNC_GROUP_ID && item.id === 'crosshair'" aria-hidden="true" />
        <IconArrowsHorizontal v-else-if="group.id === SYNC_GROUP_ID && item.id === 'timeRange'" aria-hidden="true" />
        <IconDeviceFloppy v-else-if="group.id === LAYOUT_MENU.group.actions" aria-hidden="true" />
        <IconPlus v-else-if="group.id === LAYOUT_MENU.group.create" aria-hidden="true" />
        <span>{{ item.label }}</span>
      </button>
    </template>
    <template #item-status="{ group, item }">
      <span v-if="item.id === LAYOUT_MENU.item.autosave" class="drop-menu__switch">
        <ToggleSwitchTrack size="compact" :checked="autoSave" />
      </span>
      <span v-else-if="group.id === SYNC_GROUP_ID && multiGrid" class="drop-menu__switch">
        <ToggleSwitchTrack size="compact" :checked="syncFlagChecked(item.id)" />
      </span>
    </template>
    <template #item-action="{ group, item }">
      <button
        v-if="group.id === LAYOUT_MENU.group.layouts"
        type="button"
        :disabled="busy"
        :aria-label="`复制 ${item.label}`"
        @click.stop="openNaming('duplicate', { id: item.id, name: item.label })"
      ><IconCopy aria-hidden="true" /></button>
      <button
        v-if="group.id === LAYOUT_MENU.group.layouts"
        type="button"
        :disabled="busy"
        :aria-label="`重命名 ${item.label}`"
        @click.stop="openNaming('rename', { id: item.id, name: item.label })"
      ><IconPencil aria-hidden="true" /></button>
      <button
        v-if="group.id === LAYOUT_MENU.group.layouts && item.deletable"
        type="button"
        class="drop-menu__action--danger"
        :disabled="busy"
        :aria-label="`删除 ${item.label}`"
        @click.stop="remove(item.id)"
      ><IconTrash aria-hidden="true" /></button>
    </template>
  </MenuSurface>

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
  import '@vue-src/components/common/menu/control-button.css'

  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import ToggleSwitchTrack from '@vue-src/components/common/form/ToggleSwitchTrack.vue'
  import type { DropMenuGroup } from '@vue-src/components/common/menu/DropMenu.vue'
  import type { DropMenuItem } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuButton } from '@vue-src/components/common/menu/useMenuButton.js'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { LAYOUT_MENU, useLayouts } from '@vue-src/composables/chart/useLayouts.js'
  import {
    type ChartSyncFlags,
    MULTI_CHART_GRID_KEY,
    MULTI_CHART_TOPOLOGIES,
  } from '@vue-src/features/multi-chart/multiChartGrid.js'
  import { computed, inject, toRef } from 'vue'
  import IconArrowsHorizontal from '~icons/tabler/arrows-horizontal'
  import IconClock from '~icons/tabler/clock'
  import IconCopy from '~icons/tabler/copy'
  import IconCrosshair from '~icons/tabler/crosshair'
  import IconDeviceFloppy from '~icons/tabler/device-floppy'
  import IconPencil from '~icons/tabler/pencil'
  import IconPlus from '~icons/tabler/plus'
  import IconTarget from '~icons/tabler/target'
  import IconTrash from '~icons/tabler/trash'
  import LayoutNameDialog from './LayoutNameDialog.vue'

  const SYNC_GROUP_ID = 'multi-chart-sync'
  const SYNC_ITEMS: ReadonlyArray<{ id: keyof ChartSyncFlags; label: string }> = [
    { id: 'symbol', label: '品种联动' },
    { id: 'interval', label: '周期联动' },
    { id: 'crosshair', label: '十字线同步' },
    { id: 'timeRange', label: '时间轴联动' },
  ]

  const props = defineProps<{ controller: ChartController | null }>()
  const multiGrid = inject(MULTI_CHART_GRID_KEY, null)
  const menu = useMenuButton(undefined, 'dialog')
  const {
    groups,
    currentName,
    busy,
    message,
    autoSave,
    dirty,
    naming,
    namingTitle,
    namingConfirmLabel,
    namingError,
    refresh,
    onSelect,
    openNaming,
    closeNaming,
    submitNaming,
    remove,
  } = useLayouts(toRef(props, 'controller'))

  const activeTopology = computed(() => multiGrid?.topology.value ?? '1x1')

  const mergedGroups = computed<ReadonlyArray<DropMenuGroup>>(() => {
    if (!multiGrid) return groups.value
    const syncGroup: DropMenuGroup = {
      id: SYNC_GROUP_ID,
      label: '多图联动',
      items: SYNC_ITEMS.map((item) => ({
        id: item.id,
        label: item.label,
      })),
    }
    return [syncGroup, ...groups.value]
  })

  function syncFlagChecked(id: string): boolean {
    if (!multiGrid) return false
    if (id === 'symbol' || id === 'interval' || id === 'crosshair' || id === 'timeRange') {
      return multiGrid.sync.value[id]
    }
    return false
  }

  function handleSelect(groupId: string, itemId: string): void {
    if (groupId === SYNC_GROUP_ID && multiGrid) {
      if (
        itemId === 'symbol' ||
        itemId === 'interval' ||
        itemId === 'crosshair' ||
        itemId === 'timeRange'
      ) {
        multiGrid.toggleSync(itemId)
      }
      return
    }
    onSelect(groupId, itemId)
  }

  /** 开关与单选共用按钮的按下态；命令项不设置 aria-pressed。 */
  function rowPressed(groupId: string, item: DropMenuItem): boolean | undefined {
    if (groupId === SYNC_GROUP_ID) return syncFlagChecked(item.id)
    return item.id === LAYOUT_MENU.item.autosave ? autoSave.value : item.checked
  }
</script>

<style scoped>
  .layout-trigger {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
  }

  .layout-trigger__glyph {
    width: 15px;
    height: 12px;
    flex: 0 0 auto;
    opacity: 0.86;
  }

  .symbol-chip__code {
    display: block;
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .layout-grid-picker {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-4, 4px);
    padding: var(--klc-space-6, 6px) var(--klc-space-8, 8px);
    border-bottom: 1px solid var(--klc-color-border-light);
  }

  .layout-grid-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 26px;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--klc-radius-sm, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .layout-grid-btn:hover {
    color: var(--klc-color-ui-text);
    background: var(--klc-color-ui-hover);
  }

  .layout-grid-btn.is-active {
    color: var(--klc-color-ui-accent);
    border-color: var(--klc-color-ui-accent);
    background: color-mix(in srgb, var(--klc-color-ui-accent) 12%, transparent);
  }

  .layout-grid-btn__icon {
    width: 18px;
    height: 14px;
  }
</style>
