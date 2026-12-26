<!-- 弹窗动作条原语：统一承载左右动作分组、内容 inset 与按钮文字边缘对齐。 -->
<template>
  <div class="modal-actions" :class="{ 'modal-actions--flush': !inset }">
    <div v-if="$slots.start" class="modal-actions__group">
      <slot name="start" />
    </div>
    <div v-if="$slots.end" class="modal-actions__group modal-actions__group--end">
      <slot name="end" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import './modal-actions.css'

  withDefaults(
    defineProps<{
      /** 是否消费弹窗内容 inset；内容区自身已有 inset 时关闭。 */
      inset?: boolean
    }>(),
    { inset: true },
  )
</script>
