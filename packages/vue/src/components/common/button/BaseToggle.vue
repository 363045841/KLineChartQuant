<!--
  ReUI 风格切换按钮：语义为 aria-pressed，视觉与状态全部由 BaseButton 的 toggle 档位共享，
  不再维护第二套按钮几何、尺寸与交互样式。
-->
<template>
  <BaseButton
    class="base-toggle"
    :class="[`base-toggle--variant-${variant}`, `base-toggle--size-${size}`]"
    :variant="variant === 'outline' ? 'toggle-outline' : 'toggle'"
    :size="size"
    :disabled="disabled"
  >
    <slot />
  </BaseButton>
</template>

<script setup lang="ts">
  import BaseButton from './BaseButton.vue'

  withDefaults(
    defineProps<{
      /** ReUI Toggle 档位：default 无边框，outline 带描边。 */
      variant?: 'default' | 'outline'
      /** 与 BaseButton 共用的尺寸档位。 */
      size?:
        | 'default'
        | 'chip'
        | 'sm'
        | 'icon'
        | 'icon-xs'
        | 'icon-sm'
        | 'icon-lg'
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
