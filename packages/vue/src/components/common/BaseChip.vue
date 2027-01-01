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
  import './base-chip.css'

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