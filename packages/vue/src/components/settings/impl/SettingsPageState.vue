<!-- Settings 页面级状态提示：统一承担加载、空状态和错误的居中布局、语义播报与操作入口。 -->
<template>
  <div class="settings-page-state" :role="role">
    <p class="settings-page-state__message">
      <slot />
    </p>
    <div v-if="$slots.actions" class="settings-page-state__actions">
      <slot name="actions" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import './settings-page.css'

  defineProps<{
    /** 状态语义：加载/空状态使用 status，错误使用 alert。 */
    role: 'status' | 'alert'
  }>()
</script>
