<!-- 紧凑幽灵图标按钮：沿用共享 icon-compact 档位（24px 命中区 / 16px 图标）与无障碍名称。 -->
<template>
  <BaseButton
    class="agent-icon-button"
    variant="ghost"
    size="icon-compact"
    :tone="tone"
    :disabled="disabled"
    :aria-label="label"
  >
    <component :is="icon" aria-hidden="true" />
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
      /** 状态反馈色。 */
      tone?: 'default' | 'success' | 'danger'
      /** 禁用态。 */
      disabled?: boolean
    }>(),
    {
      tone: 'default',
      disabled: false,
    },
  )
</script>
