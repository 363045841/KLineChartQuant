<!-- 商品搜索空状态：加载、无结果与请求失败共用同一套布局。 -->
<template>
  <div class="symbol-search-empty">
    <LoadingSpinner v-if="loading" :size="32" class="symbol-search-empty__spinner" />
    <IconSearch v-else class="symbol-search-empty__icon" aria-hidden="true" />
    <span>{{ loading ? '正在搜索' : error ? '搜索失败' : '未找到相关商品' }}</span>
  </div>
</template>

<script setup lang="ts">
  import LoadingSpinner from '@vue-src/components/common/feedback/LoadingSpinner.vue'
  import { IconSearch } from '@vue-src/icons/index.js'

  withDefaults(defineProps<{ loading?: boolean; error?: boolean }>(), {
    loading: false,
    error: false,
  })
</script>

<style scoped>
  .symbol-search-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 28px var(--klc-space-12);
    color: var(--klc-color-ui-muted);
    font-size: 13px;
    text-align: center;
    gap: 2px;
  }

  .symbol-search-empty__icon {
    width: 32px;
    height: 32px;
    margin-bottom: var(--klc-space-8, 8px);
    opacity: 0.42;
  }

  .symbol-search-empty__spinner {
    margin-bottom: var(--klc-space-8, 8px);
  }
</style>
