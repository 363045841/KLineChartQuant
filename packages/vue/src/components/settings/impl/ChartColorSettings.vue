<!-- 显示与配色页的配色编辑区：按明暗主题切换颜色预设，不再折叠隐藏。 -->
<template>
  <div class="appearance__colors">
    <BaseTabs v-model="editingTheme" :tabs="themes" aria-label="配色主题" />
    <ColorPresetPanel
      ref="colors"
      :color-preset-settings="settings.colorPresetSettings"
      :editing-theme="editingTheme"
      :is-asia-market="settings.isAsiaMarket"
      @update:color-preset-settings="emit('colors', $event)"
    />
    <BaseButton @click="colors?.resetCurrentThemeColors()">重置颜色</BaseButton>
  </div>
</template>

<script setup lang="ts">
  import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import ColorPresetPanel from '@vue-src/components/color/impl/ColorPresetPanel.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import { ref, useTemplateRef } from 'vue'

  const props = defineProps<{ settings: ChartSettings; theme: ColorPresetThemeName }>()
  const emit = defineEmits<{ colors: [value: ColorPresetSettings] }>()
  const themes: readonly { id: ColorPresetThemeName; label: string }[] = [
    { id: 'light', label: '浅色' },
    { id: 'dark', label: '深色' },
  ]
  const editingTheme = ref<ColorPresetThemeName>(props.theme)
  const colors = useTemplateRef<InstanceType<typeof ColorPresetPanel>>('colors')
</script>

<style scoped>
  .appearance__colors {
    display: grid;
    gap: var(--klc-space-12);
    padding: var(--klc-space-12);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md);
    min-inline-size: 0;
  }
</style>
