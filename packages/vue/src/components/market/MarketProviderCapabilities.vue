<!-- Provider 能力标签：复用共享胶囊，无能力时不渲染占位。 -->
<template>
  <span v-if="badges.length > 0" class="provider-capabilities">
    <BaseChip v-for="badge in badges" :key="badge">{{ badge }}</BaseChip>
  </span>
</template>

<script setup lang="ts">
  import BaseChip from '@vue-src/components/common/BaseChip.vue'

  defineProps<{ badges: readonly string[] }>()
</script>

<style scoped>
  .provider-capabilities {
    display: flex;
    flex: 0 0 auto;
    flex-wrap: nowrap;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }
</style>
