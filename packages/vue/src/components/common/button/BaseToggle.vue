<!--
  ReUI 风格切换按钮原语：aria-pressed 表达按住态，用于分段选项、预设与工具栏开关。
  视觉规则移植自 ReUI / shadcn base-nova Toggle，颜色全部消费界面 Token。
-->
<template>
  <button
    type="button"
    class="base-toggle"
    :class="[`base-toggle--variant-${variant}`, `base-toggle--size-${size}`]"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
  withDefaults(
    defineProps<{
      /** ReUI Toggle 档位：default 无边框，outline 带描边。 */
      variant?: 'default' | 'outline'
      /** 尺寸：文本档 sm=24px / default=32px，图标档与 ReUI Button 的 icon 尺寸一致。 */
      size?: 'default' | 'sm' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg'
      /** 禁用态。 */
      disabled?: boolean
    }>(),
    {
      variant: 'default',
      size: 'default',
      disabled: false,
    },
  )
</script>

<style scoped>
  .base-toggle {
    --_base-toggle-bg: transparent;
    --_base-toggle-fg: var(--klc-color-ui-muted);
    --_base-toggle-hover-bg: var(--klc-color-ui-hover);
    --_base-toggle-hover-fg: var(--klc-color-ui-text);
    --_base-toggle-border-color: transparent;
    --_base-toggle-icon-size: var(--klc-space-16);

    box-sizing: border-box;
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-4);
    min-width: 0;
    height: 28px;
    padding-block: 0;
    padding-inline: var(--klc-space-8);
    border: 1px solid var(--_base-toggle-border-color);
    border-radius: var(--klc-radius-md);
    background-clip: padding-box;
    background-color: var(--_base-toggle-bg);
    color: var(--_base-toggle-fg);
    font-family: inherit;
    font-size: var(--klc-text-13-font-size);
    font-weight: var(--klc-font-weight-ui);
    line-height: var(--klc-text-13-line-height);
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    outline: none;
    transition:
      background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      border-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      box-shadow var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      translate var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .base-toggle :slotted(svg) {
    pointer-events: none;
    flex-shrink: 0;
    width: var(--_base-toggle-icon-size);
    height: var(--_base-toggle-icon-size);
  }

  .base-toggle--variant-outline {
    --_base-toggle-bg: transparent;
    --_base-toggle-fg: var(--klc-color-ui-text);
    --_base-toggle-border-color: var(--klc-color-ui-border);
  }

  .base-toggle[aria-pressed='true'] {
    --_base-toggle-bg: var(--klc-color-ui-selected);
    --_base-toggle-fg: var(--klc-color-ui-text);
    --_base-toggle-hover-bg: var(--klc-color-ui-selected);
    --_base-toggle-hover-fg: var(--klc-color-ui-text);
  }

  .base-toggle[aria-expanded='true'] {
    background-color: var(--_base-toggle-hover-bg);
    color: var(--_base-toggle-hover-fg);
  }

  @media (hover: hover) and (pointer: fine) {
    .base-toggle:hover:not(:disabled) {
      background-color: var(--_base-toggle-hover-bg);
      color: var(--_base-toggle-hover-fg);
    }
  }

  .base-toggle:active:not(:disabled) {
    translate: 0 1px;
  }

  .base-toggle:focus-visible {
    border-color: var(--klc-color-ui-focus);
    box-shadow: 0 0 0 var(--klc-space-4) var(--klc-color-ui-focus-ring);
  }

  .base-toggle:disabled {
    pointer-events: none;
    opacity: 0.5;
    cursor: default;
  }

  .base-toggle--size-sm {
    height: var(--klc-space-24);
    gap: var(--klc-space-4);
    padding-inline: var(--klc-space-8);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    --_base-toggle-icon-size: var(--klc-space-12);
  }

  .base-toggle--size-default {
    height: 28px;
    gap: var(--klc-space-4);
    padding-inline: var(--klc-space-8);
    font-size: var(--klc-text-13-font-size);
    line-height: var(--klc-text-13-line-height);
  }

  .base-toggle--size-icon-xs,
  .base-toggle--size-icon-sm,
  .base-toggle--size-icon,
  .base-toggle--size-icon-lg {
    padding-inline: 0;
    gap: 0;
  }

  .base-toggle--size-icon-xs {
    width: var(--klc-space-24);
    height: var(--klc-space-24);
    --_base-toggle-icon-size: var(--klc-space-12);
  }

  .base-toggle--size-icon-sm {
    width: var(--klc-space-32);
    height: var(--klc-space-32);
  }

  .base-toggle--size-icon {
    width: calc(var(--klc-space-32) + var(--klc-space-4));
    height: calc(var(--klc-space-32) + var(--klc-space-4));
  }

  .base-toggle--size-icon-lg {
    width: var(--klc-space-40);
    height: var(--klc-space-40);
  }
</style>
