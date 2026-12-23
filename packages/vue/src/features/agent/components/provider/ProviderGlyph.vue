<!-- 提供商的通用字形标识块：提供商名称首字，不伪造品牌 Logo。 -->
<template>
  <span class="provider-glyph provider-inset-surface" aria-hidden="true">{{ initial }}</span>
</template>

<script setup lang="ts">
  import './provider-surface.css'

  import { computed } from 'vue'

  const props = defineProps<{ name: string }>()
  const initial = computed(() => props.name.trim().slice(0, 1).toUpperCase())
</script>

<style scoped>
  .provider-glyph {
    display: inline-grid;
    flex: 0 0 auto;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 10px;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-16-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: 1;
  }
</style>
