<!-- 通用 Navigator 分组目录：按分组渲染页面入口与当前页状态。 -->
<template>
  <div v-for="group in groups" :key="group.id" class="navigator-group" :data-group="group.id">
    <h3 class="navigator-group__title">{{ group.label }}</h3>
    <button
      v-for="entry in group.pages"
      :key="entry.id"
      type="button"
      class="navigator-item"
      :aria-current="entry.id === activePageId ? 'page' : undefined"
      :aria-controls="activePageId ? panelId : undefined"
      @click="emit('select', entry.id)"
    >
      <component :is="entry.icon" class="navigator-item__icon klc-icon--mono" aria-hidden="true" />
      <span class="navigator-item__label">{{ entry.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/navigation/navigator-group.css'
  import type { NavigatorGroup } from './types.js'

  defineProps<{
    groups: readonly NavigatorGroup[]
    activePageId: string | null
    panelId: string
  }>()
  const emit = defineEmits<{ select: [page: string] }>()
</script>
