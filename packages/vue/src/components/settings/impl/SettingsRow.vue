<!-- 单行设置：固定标签列与紧邻的控制列；区块字段走 SettingsSection，本组件只承载一种布局。 -->
<template>
  <div class="settings-item" :style="labelWidth ? { '--settings-label-width': labelWidth } : undefined">
    <span v-if="label" class="form-label" :title="title ?? label">
      {{ label }}
      <span v-if="mixed" class="settings-mixed">混合</span>
    </span>
    <div class="settings-item__control">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/form/form-label.css'
  import '@vue-src/components/common/settings-item.css'

  withDefaults(
    defineProps<{
      label?: string
      title?: string
      mixed?: boolean
      /** 标签列宽；默认 120px。 */
      labelWidth?: string
    }>(),
    {
      label: '',
      title: '',
      mixed: false,
      labelWidth: '',
    },
  )
</script>

<style scoped>
  @container (max-width: 280px) {
    .settings-item {
      grid-template-columns: minmax(0, 1fr);
      row-gap: var(--settings-stack-gap, var(--klc-space-8, 8px));
    }

    .settings-item__control {
      max-inline-size: 100%;
    }
  }
</style>
