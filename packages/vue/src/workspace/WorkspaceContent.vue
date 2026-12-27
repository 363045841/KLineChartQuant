<!-- 每个标签持有独立工作台；切换只改变可见性，不重建图表实例。 -->
<template>
  <div class="workspace-content">
    <KlineWorkbench
      v-for="tab in tabs"
      v-show="tab.id === activeTabId"
      :key="tab.id"
      v-bind="workbenchWithTheme"
      :restore-layout="true"
      :layout-storage-id="tab.id"
      :legacy-layout-symbol="tab.spec"
      :agent-context-active="tab.id === activeTabId"
      @controller-ready="charts.onControllerReady(tab.id, $event)"
      @error="emit('error', $event, tab.id)"
    >
      <template v-if="$slots['toolbar-start']" #toolbar-start>
        <slot name="toolbar-start" :tab="tab" :active="tab.id === activeTabId" />
      </template>
      <template v-if="$slots['source-management']" #source-management>
        <slot name="source-management" :tab="tab" :active="tab.id === activeTabId" />
      </template>
      <template v-if="$slots['chart-overlay']" #chart-overlay>
        <slot name="chart-overlay" :tab="tab" :active="tab.id === activeTabId" />
      </template>
    </KlineWorkbench>
  </div>
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import { useThemeMode } from '@vue-src/composables/theme/useThemeMode.js'
  import { computed } from 'vue'
  import KlineWorkbench from '../workbench/KlineWorkbench.vue'
  import type { KlineWorkbenchProps } from '../workbench/types.js'
  import { useWorkspaceCharts } from './impl/useWorkspaceCharts.js'
  import type { WorkspaceTab, WorkspaceTabPresentation } from './types.js'

  const props = defineProps<{
    tabs: readonly WorkspaceTab[]
    activeTabId: string
    workbench?: KlineWorkbenchProps
  }>()
  const emit = defineEmits<{
    'presentation-change': [tabId: string, presentation: WorkspaceTabPresentation]
    'active-controller': [controller: ChartController]
    'theme-change': [theme: 'light' | 'dark']
    error: [error: Error, tabId: string]
  }>()
  const { mode } = useThemeMode()
  /**
   * 新建标签时把当前明暗偏好作为图表的初始设置下传。
   * 图表默认设置是 dark，若等 controller-ready 再同步，新标签会先画一帧深色再切回浅色。
   */
  const workbenchWithTheme = computed<KlineWorkbenchProps>(() => {
    const base = props.workbench ?? {}
    const chart = base.chart ?? {}
    return {
      ...base,
      chart: { ...chart, settings: { ...chart.settings, theme: mode.value } },
    }
  })
  const charts = useWorkspaceCharts(
    {
      tabs: () => props.tabs,
      activeTabId: () => props.activeTabId,
      themeMode: mode,
    },
    {
      presentation: (tabId, presentation) => emit('presentation-change', tabId, presentation),
      active: (controller) => emit('active-controller', controller),
      theme: (theme) => emit('theme-change', theme),
    },
  )
</script>

<style scoped>
  .workspace-content {
    position: relative;
    flex: 1;
    min-width: 0;
    min-height: 0;
    overflow: hidden;
  }
</style>
