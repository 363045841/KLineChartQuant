<!-- 圆形运行操作按钮：沿用共享 icon-compact 档位、圆形外形与加载/破坏性状态。 -->
<template>
  <BaseButton
    class="agent-send-button"
    :variant="action === 'stop' ? 'destructive' : 'default'"
    size="icon-compact"
    shape="circle"
    :type="type"
    :disabled="disabled"
    :aria-label="label"
    :aria-busy="loading || undefined"
  >
    <IconLoader2 v-if="loading" class="agent-send-button__spinner klc-spin" aria-hidden="true" />
    <IconPlayerStopFilled v-else-if="action === 'stop'" aria-hidden="true" />
    <IconArrowUp v-else aria-hidden="true" />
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
