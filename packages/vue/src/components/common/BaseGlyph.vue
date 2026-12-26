<!-- 通用字形标识块：以首字标识实体，不伪造品牌 Logo。 -->
<template>
  <span class="base-glyph base-inset-surface" aria-hidden="true">{{ initial }}</span>
</template>

<script setup lang="ts">
  import './inset-surface.css'

  import { computed } from 'vue'

  const props = defineProps<{ text: string }>()
  const initial = computed(() => props.text.trim().slice(0, 1).toUpperCase())
</script>

<style scoped>
  .base-glyph {
    display: inline-grid;
    flex: 0 0 auto;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: var(--klc-radius-md);
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-14-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: 1;
  }
</style>
