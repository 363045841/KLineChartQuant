<!-- 颜色预设面板：复用标准设置行，左侧标签左对齐，右侧色块触发器对齐，按主题提交完整覆盖快照。 -->
<template>
  <div class="settings-form color-preset-panel">
    <section
      v-for="group in groups"
      :key="group.id"
      class="color-preset-group"
      :aria-label="group.label"
    >
      <div class="settings-form__heading">{{ group.label }}</div>
      <SettingsRow v-for="item in group.items" :key="item.key" :label="item.label">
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
  import SettingsRow from '@vue-src/components/settings/impl/SettingsRow.vue'
  import '@vue-src/components/settings/impl/settings-form.css'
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
    gap: var(--klc-space-8, 8px);
    min-inline-size: 0;
  }

  .color-preset-value {
    overflow: hidden;
    color: var(--klc-color-ui-muted);
    font-family: var(--klc-font-family-mono);
    font-size: var(--klc-text-copy-12-font-size, 12px);
    line-height: var(--klc-text-copy-12-line-height, 16px);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
