<!-- 圆形运行操作按钮：统一 24px 圆形几何、16px 图标与加载/破坏性状态。 -->
<template>
  <BaseButton
    class="agent-send-button"
    :variant="action === 'stop' ? 'destructive' : 'default'"
    size="icon-xs"
    :type="type"
    :disabled="disabled"
    :aria-label="label"
    :aria-busy="loading || undefined"
  >
    <IconLoader2 v-if="loading" class="agent-send-button__spinner klc-spin" :size="16" aria-hidden="true" />
    <IconPlayerStopFilled v-else-if="action === 'stop'" :size="16" aria-hidden="true" />
    <IconArrowUp v-else :size="16" aria-hidden="true" />
  </BaseButton>
</template>

<script setup lang="ts">
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { IconArrowUp, IconLoader2, IconPlayerStopFilled } from '@vue-src/icons/index.js'

  withDefaults(
    defineProps<{
      /** 操作语义：发送或停止运行。 */
      action?: 'send' | 'stop'
      /** 原生 button type。 */
      type?: 'button' | 'submit'
      /** 是否处于异步进行中，显示加载图标并暴露 aria-busy。 */
      loading?: boolean
      /** 禁用态。 */
      disabled?: boolean
      /** 无障碍名称。 */
      label: string
    }>(),
    {
      action: 'send',
      type: 'button',
      loading: false,
      disabled: false,
    },
  )
</script>

<style scoped>
  .agent-send-button {
    border-radius: var(--klc-radius-full, 9999px);
  }
</style>
