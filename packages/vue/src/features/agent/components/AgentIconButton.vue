<!-- 紧凑幽灵图标按钮：统一 24px 按钮、16px 图标与无障碍名称。 -->
<template>
  <BaseButton
    class="agent-icon-button"
    :variant="variant"
    size="icon-xs"
    :disabled="disabled"
    :aria-label="label"
  >
    <component :is="icon" :size="16" aria-hidden="true" />
  </BaseButton>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import type { Component } from 'vue'

  withDefaults(
    defineProps<{
      /** 图标组件，由调用方按状态选择。 */
      icon: Component
      /** 无障碍名称。 */
      label: string
      /** ReUI 按钮档位。 */
      variant?: 'ghost' | 'secondary' | 'outline' | 'destructive'
      /** 禁用态。 */
      disabled?: boolean
    }>(),
    {
      variant: 'ghost',
      disabled: false,
    },
  )
</script>
