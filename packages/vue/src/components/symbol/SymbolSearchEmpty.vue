<!-- 商品搜索空状态：无结果与请求失败共用同一图标与文案布局。 -->
<template>
  <div :class="emptyClass">
    <IconSearch
      class="symbol-search-empty__icon"
      aria-hidden="true"
    />
    <span>{{ error ? '搜索失败' : '未找到相关商品' }}</span>
  </div>
</template>

<script setup lang="ts">
  import './symbol-list.css'
  import { IconSearch } from '@vue-src/icons/index.js'

  withDefaults(
    defineProps<{
      error?: boolean
      /** 保留调用方的列表空状态类名，复用现有 scoped 样式。 */
      emptyClass?: string
    }>(),
    { error: false, emptyClass: 'symbol-list__empty' },
  )
</script>

<style scoped>
  .symbol-search-empty__icon {
    width: 32px;
    height: 32px;
    margin-bottom: var(--klc-space-8, 8px);
    opacity: 0.42;
  }
</style>

