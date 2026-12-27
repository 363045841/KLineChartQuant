<!-- 共享明暗模式图标单选组：读写注入的外观所有者，自动、浅色与深色保留原生键盘操作。 -->
<template>
  <div class="theme-mode" role="radiogroup" :aria-label="label">
    <span
      class="theme-mode__thumb"
      :class="{
        'theme-mode__thumb--first': activeIndex === 0,
        'theme-mode__thumb--last': activeIndex === themeModes.length - 1,
      }"
      aria-hidden="true"
      :style="{ '--theme-mode-index': activeIndex }"
    ></span>
    <BaseTooltip
      v-for="option in themeModes"
      :key="option.value"
      :content="option.label"
      placement="bottom"
    >
      <label class="theme-mode__option">
        <input
          class="theme-mode__input"
          type="radio"
          :name="groupName"
          :value="option.value"
          :checked="mode === option.value"
          :aria-label="option.label"
          @change="setMode(option.value)"
        />
        <span class="theme-mode__surface">
          <component :is="option.icon" class="theme-mode__icon" aria-hidden="true" />
        </span>
      </label>
    </BaseTooltip>
  </div>
</template>

<script setup lang="ts">
  import { THEME_MODE_OPTIONS, type ThemeMode } from '@363045841yyt/klinechart-core/config'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import { useThemeMode } from '@vue-src/composables/theme/useThemeMode.js'
  import {
    IconDeviceDesktop as IconTablerDeviceDesktop,
    IconMoon as IconTablerMoon,
    IconSun as IconTablerSun,
  } from '@vue-src/icons/index.js'
  import { computed, useId } from 'vue'

  defineProps<{ label: string }>()
  const { mode, setMode } = useThemeMode()
  const groupName = useId()
  const MODE_ICONS = {
    auto: IconTablerDeviceDesktop,
    light: IconTablerSun,
    dark: IconTablerMoon,
  } satisfies Record<ThemeMode, typeof IconTablerSun>
  const themeModes = THEME_MODE_OPTIONS.map((option) => ({
    ...option,
    icon: MODE_ICONS[option.value],
  }))

  /** 当前选中项序号，滑块据此平移；模式取值由契约保证存在于选项表中。 */
  const activeIndex = computed(() =>
    themeModes.findIndex((option) => option.value === mode.value),
  )
</script>

<style scoped>
  .theme-mode {
    --theme-mode-scale: 0.75;
    --theme-mode-size: calc(var(--klc-space-32) * var(--theme-mode-scale));

    position: relative;
    display: inline-flex;
    flex: 0 0 auto;
    overflow: hidden;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-full);
    background-color: var(--klc-color-ui-surface);
  }

  /* 选中滑块铺满整个分段，与胶囊容器之间不留内边距；圆角按首尾项贴合胶囊。 */
  .theme-mode__thumb {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: var(--theme-mode-size);
    block-size: var(--theme-mode-size);
    border-radius: 0;
    background-color: var(--klc-color-ui-hover);
    transform: translateX(calc(var(--theme-mode-index) * var(--theme-mode-size)));
    transition: transform var(--klc-motion-dur-base) var(--klc-motion-ease-out);
    pointer-events: none;
  }

  .theme-mode__thumb--first {
    border-start-start-radius: var(--klc-radius-full);
    border-end-start-radius: var(--klc-radius-full);
  }

  .theme-mode__thumb--last {
    border-start-end-radius: var(--klc-radius-full);
    border-end-end-radius: var(--klc-radius-full);
  }

  .theme-mode__option {
    position: relative;
    display: grid;
    cursor: pointer;
  }

  /* 输入覆盖完整点击区域，透明隐藏外观仍保留原生单选组的焦点与方向键行为。 */
  .theme-mode__input {
    position: absolute;
    inset: 0;
    inline-size: 100%;
    block-size: 100%;
    margin: 0;
    opacity: 0;
    cursor: inherit;
  }

  .theme-mode__surface {
    display: grid;
    place-items: center;
    inline-size: var(--theme-mode-size);
    block-size: var(--theme-mode-size);
    border-radius: 0;
    color: var(--klc-color-ui-muted);
    transition:
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
    pointer-events: none;
  }

  .theme-mode__option:hover .theme-mode__surface {
    color: var(--klc-color-ui-text);
    background-color: var(--klc-color-ui-hover);
  }

  /* 选中态背景由滑块承担，表面保持透明让滑块透出。 */
  .theme-mode__input:checked + .theme-mode__surface {
    color: var(--klc-color-ui-accent);
    background-color: transparent;
  }

  /* 容器改为 overflow 裁切后，焦点环向内收，避免被胶囊边界裁掉。 */
  .theme-mode__input:focus-visible + .theme-mode__surface {
    outline: 2px solid var(--klc-color-ui-accent);
    outline-offset: -2px;
  }

  .theme-mode__icon {
    inline-size: calc((var(--klc-space-16) + var(--klc-space-2)) * var(--theme-mode-scale));
    block-size: calc((var(--klc-space-16) + var(--klc-space-2)) * var(--theme-mode-scale));
  }
</style>
