<!-- 显示与配色页的配色编辑区：按明暗主题切换颜色预设，不再折叠隐藏。 -->
<template>
  <div class="settings-page">
    <SettingsRow :label="COLOR_THEME_ITEM.label" :item-id="COLOR_THEME_ITEM.id">
      <BaseSegmentedControl
        v-model="editingTheme"
        :options="THEME_OPTIONS"
        aria-label="配色主题"
      />
    </SettingsRow>
    <SettingsRow>
      <BaseButton variant="link" size="sm" @click="colors?.resetCurrentThemeColors()">重置配色</BaseButton>
    </SettingsRow>
    <ColorPresetPanel
      ref="colors"
      :color-preset-settings="settings.colorPresetSettings"
      :editing-theme="editingTheme"
      :is-asia-market="settings.isAsiaMarket"
      @update:color-preset-settings="emit('colors', $event)"
    />
  </div>
</template>

<script setup lang="ts">
  import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import ColorPresetPanel from '@vue-src/components/color/impl/ColorPresetPanel.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseSegmentedControl from '@vue-src/components/common/form/BaseSegmentedControl.vue'
  import '@vue-src/components/settings/impl/settings-page.css'
  import { ref, useTemplateRef } from 'vue'
  import SettingsRow from './SettingsRow.vue'
  import { COLOR_THEME_ITEM } from './settingsCatalog.js'

  const props = defineProps<{ settings: ChartSettings; theme: ColorPresetThemeName }>()
  const emit = defineEmits<{ colors: [value: ColorPresetSettings] }>()
  const THEME_OPTIONS: readonly { value: ColorPresetThemeName; label: string }[] = [
    { value: 'light', label: '浅色' },
    { value: 'dark', label: '深色' },
  ]
  const editingTheme = ref<ColorPresetThemeName>(props.theme)
  const colors = useTemplateRef<InstanceType<typeof ColorPresetPanel>>('colors')
</script>
