<!--
  共享展示胶囊：全仓库唯一的标签、元信息、状态与计数胶囊。
  基准外观为前景叠加表面 + 11px 紧凑文字 + 小圆角；语义差异只通过 tone、icon-only、mono 与 removable 表达。
-->
<template>
  <span
    class="base-chip base-inset-surface"
    :class="[
      `base-chip--${tone}`,
      { 'base-chip--icon-only': iconOnly, 'base-chip--mono': mono },
    ]"
  >
    <span class="base-chip__label"><slot /></span>
    <button
      v-if="removable"
      type="button"
      class="base-chip__remove"
      :aria-label="removeLabel"
      @click="emit('remove')"
    >
      <IconTablerX aria-hidden="true" />
    </button>
  </span>
</template>

<script setup lang="ts">
  import './inset-surface.css'

  import { IconX as IconTablerX } from '@vue-src/icons/index.js'

  withDefaults(
    defineProps<{
      /** 语义色调；默认 neutral 使用前景叠加表面。 */
      tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent'
      /** 仅承载图标的方形胶囊。 */
      iconOnly?: boolean
      /** 等宽字体与字距，用于交易代码等元信息。 */
      mono?: boolean
      /** 是否显示关闭按钮。 */
      removable?: boolean
      /** 关闭按钮的可访问名称。 */
      removeLabel?: string
    }>(),
    {
      tone: 'neutral',
      iconOnly: false,
      mono: false,
      removable: false,
      removeLabel: '移除',
    },
  )

  const emit = defineEmits<{ remove: [] }>()
</script>

<style scoped>
  .base-chip {
    box-sizing: border-box;
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    max-width: 100%;
    padding: 2px var(--klc-space-8, 8px);
    border-radius: var(--klc-radius-xs);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-11-font-size);
    line-height: var(--klc-text-11-line-height);
    white-space: nowrap;
  }

  .base-chip.base-chip--success {
    background-color: color-mix(in srgb, var(--klc-color-ui-success) 14%, transparent);
    color: var(--klc-color-ui-success);
  }

  .base-chip.base-chip--warning {
    background-color: color-mix(in srgb, var(--klc-color-ui-warning) 14%, transparent);
    color: var(--klc-color-ui-warning);
  }

  .base-chip.base-chip--danger {
    background-color: color-mix(in srgb, var(--klc-color-ui-danger) 14%, transparent);
    color: var(--klc-color-ui-danger-text);
  }

  .base-chip.base-chip--accent {
    background-color: var(--klc-color-ui-accent);
    color: var(--klc-color-ui-on-accent);
  }

  .base-chip--icon-only {
    justify-content: center;
    width: 22px;
    height: 22px;
    padding: 0;
  }

  .base-chip--mono {
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    letter-spacing: 0.03em;
    text-transform: uppercase;
  }

  .base-chip__label {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .base-chip--icon-only .base-chip__label {
    display: inline-grid;
    place-items: center;
    width: 100%;
    height: 100%;
    overflow: visible;
  }

  .base-chip--icon-only :slotted(svg) {
    width: 13px;
    height: 13px;
  }

  .base-chip__remove {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    width: 14px;
    height: 14px;
    margin-inline-end: calc(-1 * var(--klc-space-4, 4px));
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: inherit;
    cursor: pointer;
  }

  .base-chip__remove:hover {
    background: color-mix(in srgb, currentColor 14%, transparent);
  }

  .base-chip__remove:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 1px;
  }

  .base-chip__remove svg {
    width: 11px;
    height: 11px;
  }
</style>
