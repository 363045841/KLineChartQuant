<!--
  胶囊按钮原语：视觉与 BaseChip 共用同一套尺寸、颜色与 tone，根元素为原生 button。
-->
<template>
  <button
    :type="type"
    class="base-chip base-chip-button base-inset-surface"
    :class="[
      `base-chip--${tone}`,
      { 'base-chip--icon-only': iconOnly, 'base-chip--mono': mono },
    ]"
    :disabled="disabled"
  >
    <span class="base-chip__label"><slot /></span>
  </button>
</template>

<script setup lang="ts">
  import '../inset-surface.css'
  import '../base-chip.css'

  withDefaults(
    defineProps<{
      /** 原生 button type。 */
      type?: 'button' | 'submit' | 'reset'
      /** 语义色调；默认 neutral 使用前景叠加表面。 */
      tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'accent'
      /** 仅承载图标的方形胶囊。 */
      iconOnly?: boolean
      /** 等宽字体与字距，用于交易代码等元信息。 */
      mono?: boolean
      /** 禁用态。 */
      disabled?: boolean
    }>(),
    {
      type: 'button',
      tone: 'neutral',
      iconOnly: false,
      mono: false,
      disabled: false,
    },
  )
</script>
