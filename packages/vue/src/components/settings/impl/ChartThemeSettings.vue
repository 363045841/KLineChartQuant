<!-- 主题设置页：只提交主题预设生成的配色快照。 -->
<template>
  <ThemePresetPanel
    :settings="settings"
    :effective-theme="theme"
    @update:settings="applyPreset"
  />
</template>

<script setup lang="ts">
  import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import ThemePresetPanel from '@vue-src/components/theme/ThemePresetPanel.vue'

  const props = defineProps<{ settings: ChartSettings; theme: ColorPresetThemeName }>()
  const emit = defineEmits<{ colors: [value: ColorPresetSettings] }>()

  /** 主题选择生成完整快照，外观页只提交预设更新。 */
  function applyPreset(next: ChartSettings): void {
    if (next.colorPresetSettings) emit('colors', next.colorPresetSettings)
  }
</script>
