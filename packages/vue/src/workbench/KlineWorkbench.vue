<!-- 单一产品入口：立即挂载界面，脚本与 Agent 独立异步加载。 -->
<template>
  <div class="kline-workbench" :data-theme="theme">
    <WorkbenchContent
      ref="content"
      v-bind="{ ...$props, ...$attrs }"
      @controller-ready="emit('controller-ready', $event)"
      @theme-change="onThemeChange"
      @error="emit('error', $event)"
    >
      <template v-if="$slots['cloud-alerts']" #cloud-alerts="slotProps">
        <slot name="cloud-alerts" v-bind="slotProps" />
      </template>
      <template v-if="$slots['extra-panel']" #extra-panel="slotProps">
        <slot
          name="extra-panel"
          :id="slotProps.id"
          :controller="slotProps.controller"
          :side="(slotProps.side as SidePanelSide)"
          :close="slotProps.close"
        />
      </template>
    </WorkbenchContent>
  </div>
</template>

<script setup lang="ts">
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import { onErrorCaptured, shallowRef } from 'vue'
  import type { SidePanelSide } from '../features/side-panel/types.js'
  import WorkbenchContent from './impl/WorkbenchContent.vue'
  import type { KlineWorkbenchHandle, KlineWorkbenchProps } from './types.js'

  defineOptions({ inheritAttrs: false })
  withDefaults(defineProps<KlineWorkbenchProps>(), {
    agent: true,
    scripts: true,
    initialAgentPanelOpen: false,
    restoreLayout: true,
    agentContextActive: true,
  })
  const emit = defineEmits<{
    'controller-ready': [controller: ChartController]
    'theme-change': [theme: 'light' | 'dark']
    error: [error: Error]
  }>()
  const content = shallowRef<KlineWorkbenchHandle | null>(null)
  const theme = shallowRef<'light' | 'dark'>('light')
  onErrorCaptured((error) => {
    // 组件错误不能静默丢失：宿主订阅 error 事件，同时保留控制台线索。
    console.error('[workbench]', error)
    emit('error', error)
    return false
  })
  /** 工作台外壳跟随图表的有效主题，与源码预览保持一致。 */
  function onThemeChange(value: 'light' | 'dark'): void {
    theme.value = value
    emit('theme-change', value)
  }
  defineExpose({ getController: () => content.value?.getController() ?? null })
</script>

<style>
  .kline-workbench {
    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
  }
</style>
