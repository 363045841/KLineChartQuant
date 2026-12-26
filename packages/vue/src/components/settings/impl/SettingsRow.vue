<!-- 单行设置：固定标签列与右对齐的共享控件槽位；区块字段走 SettingsSection。 -->
<template>
  <SettingsItemTarget class="settings-item" :item-id="itemId">
    <span v-if="label" class="form-label" :title="title ?? label">
      {{ label }}
      <span v-if="mixed" class="settings-mixed">混合</span>
    </span>
    <div
      class="settings-item__control"
      :class="{ 'settings-item__control--standalone': !label }"
    >
      <slot />
    </div>
  </SettingsItemTarget>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/form/form-label.css'
  import '@vue-src/components/common/settings-item.css'
  import SettingsItemTarget from './SettingsItemTarget.vue'

  withDefaults(
    defineProps<{
      label?: string
      title?: string
      mixed?: boolean
      itemId?: string
    }>(),
    {
      label: '',
      title: '',
      mixed: false,
      itemId: '',
    },
  )
</script>

<style scoped>
  @container (max-width: 280px) {
    .settings-item {
      grid-template-columns: minmax(0, 1fr);
      row-gap: var(--settings-stack-gap);
    }

    .settings-item__control--standalone {
      grid-column: auto;
    }
  }
</style>
