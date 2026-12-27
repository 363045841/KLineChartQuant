<!-- 设置导航分组目录：按分组渲染页面入口并标记当前页面。 -->
<template>
  <div
    v-for="group in groups"
    :key="group.id"
    class="navigator-group"
    :data-group="group.id"
  >
    <h3 class="settings-group-title">{{ group.label }}</h3>
    <button
      v-for="entry in group.pages"
      :key="entry.id"
      type="button"
      class="navigator-item"
      :aria-current="entry.id === activePageId ? 'page' : undefined"
      :aria-controls="activePageId ? panelId : undefined"
      @click="emit('select', entry.id)"
    >
      <component
        :is="entry.icon"
        class="navigator-item__icon klc-icon--mono"
        aria-hidden="true"
      />
      <span class="navigator-item__label">{{ entry.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/navigation/navigator-group.css'
  import type { SettingsGroup, SettingsPageId } from '../types.js'

  defineProps<{
    groups: readonly SettingsGroup<SettingsPageId>[]
    activePageId: SettingsPageId | null
    panelId: string
  }>()
  const emit = defineEmits<{ select: [page: SettingsPageId] }>()
</script>

<style scoped>
  .navigator-group[data-group='market'] {
    --navigator-group-accent: var(--klc-color-time-share-price-line);
  }

  .navigator-group[data-group='agent'] {
    --navigator-group-accent: var(--klc-color-avwap-line);
  }

  .navigator-group[data-group='appearance'] {
    --navigator-group-accent: var(--klc-color-time-share-avg-line);
  }

  .navigator-group[data-group='chart'] {
    --navigator-group-accent: var(--klc-color-palette-i3);
  }

  .navigator-group[data-group='experiment'] {
    --navigator-group-accent: var(--klc-color-palette-i5);
  }

  .navigator-group[data-group='about'] {
    --navigator-group-accent: var(--klc-color-ui-muted);
  }
</style>
