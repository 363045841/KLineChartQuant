<!-- 外观页的主题预设与配色编辑。 -->
<template>
  <div class="appearance">
    <ThemePresetPanel
      :settings="settings"
      :effective-theme="theme"
      @update:settings="applyPreset"
    />
    <details class="appearance__colors">
      <summary class="appearance__colors-summary">
        <span>配色</span>
        <IconChevronDown class="appearance__colors-chevron" aria-hidden="true" />
      </summary>
      <BaseTabs v-model="editingTheme" :tabs="themes" aria-label="配色主题" />
      <ColorPresetPanel
        ref="colors"
        :color-preset-settings="settings.colorPresetSettings"
        :editing-theme="editingTheme"
        :is-asia-market="settings.isAsiaMarket"
        @update:color-preset-settings="emit('colors', $event)"
      />
      <BaseButton @click="colors?.resetCurrentThemeColors()">重置颜色</BaseButton>
    </details>
  </div>
</template>

<script setup lang="ts">
  import type { ColorPresetSettings, ColorPresetThemeName } from '@363045841yyt/klinechart-core'
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import ColorPresetPanel from '@vue-src/components/color/impl/ColorPresetPanel.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import ThemePresetPanel from '@vue-src/components/theme/ThemePresetPanel.vue'
  import { IconChevronDown } from '@vue-src/icons/index.js'
  import { ref, useTemplateRef } from 'vue'

  const props = defineProps<{ settings: ChartSettings; theme: ColorPresetThemeName }>()
  const emit = defineEmits<{ colors: [value: ColorPresetSettings] }>()
  const themes: readonly { id: ColorPresetThemeName; label: string }[] = [
    { id: 'light', label: '浅色' },
    { id: 'dark', label: '深色' },
  ]
  const editingTheme = ref<ColorPresetThemeName>(props.theme)
  const colors = useTemplateRef<InstanceType<typeof ColorPresetPanel>>('colors')

  /** 主题选择生成完整快照，外观页只提交预设更新。 */
  function applyPreset(next: ChartSettings): void {
    if (next.colorPresetSettings) emit('colors', next.colorPresetSettings)
  }
</script>

<style scoped>
  .appearance {
    display: grid;
    gap: var(--klc-space-16);
    margin-block: var(--klc-space-16);
  }

  .appearance__colors {
    padding: var(--klc-space-12) var(--base-modal-content-inset);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-md);
  }

  .appearance__colors-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8);
    list-style: none;
    cursor: pointer;
  }

  .appearance__colors-summary::-webkit-details-marker {
    display: none;
  }

  .appearance__colors-summary:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  .appearance__colors-chevron {
    flex: none;
    width: 14px;
    height: 14px;
    color: var(--klc-color-ui-muted);
    transition: transform var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .appearance__colors[open] .appearance__colors-chevron {
    transform: rotate(180deg);
  }
</style>
