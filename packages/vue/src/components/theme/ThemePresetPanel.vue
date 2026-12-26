<!-- 五种独立视觉风格，卡片和实际图表共用 Core Token。 -->
<template>
  <section class="theme-presets settings-group" aria-label="主题">
    <h4 class="settings-group-title">主题</h4>
    <div class="theme-presets__grid">
      <SettingsItemTarget
        v-for="preset in presets"
        :key="preset.id"
        tag="button"
        type="button"
        class="theme-preset"
        :item-id="preset.id"
        :full-bleed="false"
        :style="preset.style"
        :aria-pressed="isSelected(preset)"
        @click="selectPreset(preset)"
      >
        <span class="theme-preset__sample" aria-hidden="true">
          <span class="theme-preset__accent"></span>
          <span class="theme-preset__choose">
            <IconTablerCheck v-if="isSelected(preset)" />
          </span>
        </span>
        <strong>{{ preset.label }}</strong>
      </SettingsItemTarget>
    </div>
  </section>
</template>

<script setup lang="ts">
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import '@vue-src/components/settings/impl/settings-page.css'
  import SettingsItemTarget from '@vue-src/components/settings/impl/SettingsItemTarget.vue'
  import { useThemePresets } from '@vue-src/composables/theme/useThemePresets.js'
  import { IconCheck as IconTablerCheck } from '@vue-src/icons/index.js'

  const props = defineProps<{
    settings: ChartSettings
    /** 当前已生效的明暗模式；未确认的 settings.theme 草稿不能影响卡片配色。 */
    effectiveTheme: 'light' | 'dark'
  }>()
  const emit = defineEmits<{ 'update:settings': [settings: ChartSettings] }>()
  const { presets, isSelected, selectPreset } = useThemePresets(
    () => props.settings,
    (settings) => emit('update:settings', settings),
    () => props.effectiveTheme,
  )
</script>

<style scoped>
  .theme-presets {
    min-inline-size: 0;
  }

  .theme-presets__grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--klc-space-8);
  }

  .theme-preset {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    gap: var(--klc-space-8);
    min-inline-size: 0;
    padding: var(--klc-space-12);
    border: 0;
    border-radius: var(--klc-radius-md);
    background: var(--preset-background);
    color: var(--preset-text);
    text-align: left;
    cursor: pointer;
    font: inherit;
    line-height: var(--klc-text-12-line-height);
  }

  /* 选中态只靠勾选标记区分；键盘聚焦保留无障碍焦点环。 */
  .theme-preset:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 3px;
  }

  .theme-preset strong {
    font-size: var(--klc-text-12-font-size);
  }

  .theme-preset__sample {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    block-size: var(--klc-space-24);
    font-size: var(--klc-text-12-font-size);
  }

  .theme-preset__accent {
    inline-size: var(--klc-space-24);
    block-size: var(--klc-space-16);
    border-radius: var(--klc-radius-xs);
    background: var(--preset-accent);
  }

  .theme-preset__choose {
    display: inline-flex;
    margin-inline-start: auto;
    color: var(--preset-accent);
  }

  .theme-preset__choose svg {
    inline-size: var(--klc-space-16);
    block-size: var(--klc-space-16);
  }
</style>
