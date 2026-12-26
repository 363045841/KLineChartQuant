<!-- 颜色预设面板：复用标准设置布局与 SettingsRow，左侧标签左对齐，右侧色块触发器对齐。 -->
<template>
  <div class="settings-page">
    <section
      v-for="group in groups"
      :key="group.id"
      class="settings-group"
      :aria-label="group.label"
    >
      <h4 class="settings-group-title">{{ group.label }}</h4>
      <SettingsRow
        v-for="item in group.items"
        :key="item.key"
        :label="item.label"
        :item-id="item.key"
      >
        <div class="color-preset-control">
          <span class="color-preset-value" :title="item.value">{{ item.value }}</span>
          <ColorPicker
            :model-value="item.value"
            :label="item.label"
            :preserve-tokens="false"
            @update:model-value="setColorValue(item.key, $event)"
          />
        </div>
      </SettingsRow>
    </section>
  </div>
</template>

<script setup lang="ts">
  import type { ColorPresetSettings } from '@363045841yyt/klinechart-core'
  import '@vue-src/components/settings/impl/settings-page.css'
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import type { ColorPresetPanelProps } from '../types.js'
  import ColorPicker from './ColorPicker.vue'
  import { useColorPresetPanel } from './useColorPresetPanel.js'

  const props = defineProps<ColorPresetPanelProps>()
  const emit = defineEmits<{
    'update:colorPresetSettings': [value: ColorPresetSettings]
  }>()

  const { groups, setColorValue, resetCurrentThemeColors } = useColorPresetPanel(props, (value) =>
    emit('update:colorPresetSettings', value),
  )

  defineExpose({ resetCurrentThemeColors })
</script>

<style scoped>
  .color-preset-control {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .color-preset-value {
    overflow: hidden;
    color: var(--klc-color-ui-muted);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-copy-12-font-size);
    line-height: var(--klc-text-copy-12-line-height);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
