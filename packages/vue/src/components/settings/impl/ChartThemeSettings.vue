<!-- 主题设置页：明暗模式直接写入外观所有者，主题预设提交配色快照。 -->
<template>
  <section class="settings-group" aria-label="外观">
    <h4 class="settings-group-title">外观</h4>
    <SettingsRow :label="THEME_MODE_ITEM.label" :item-id="THEME_MODE_ITEM.id">
      <ThemeModeControl :label="THEME_MODE_ITEM.label" />
    </SettingsRow>
  </section>
  <ThemePresetPanel
    :settings="settings"
    :effective-theme="theme"
    @update:settings="applyPreset"
  />
</template>

<script setup lang="ts">
  import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import '@vue-src/components/settings/impl/settings-page.css'
  import ThemeModeControl from '@vue-src/components/theme/ThemeModeControl.vue'
  import ThemePresetPanel from '@vue-src/components/theme/ThemePresetPanel.vue'
  import SettingsRow from './SettingsRow.vue'
  import { THEME_MODE_ITEM } from './settingsCatalog.js'

  defineProps<{ settings: ChartSettings; theme: ColorPresetThemeName }>()
  const emit = defineEmits<{ colors: [value: ColorPresetSettings] }>()

  /** 主题选择生成完整快照，外观页只提交预设更新。 */
  function applyPreset(next: ChartSettings): void {
    if (next.colorPresetSettings) emit('colors', next.colorPresetSettings)
  }
</script>
