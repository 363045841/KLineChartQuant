<!-- 单行设置：标签左、控件右；区块字段走 SettingsSection，本组件只承载一种布局。 -->
<template>
  <div class="settings-item" :style="labelWidth ? { '--settings-label-width': labelWidth } : undefined">
    <span v-if="label" class="settings-item__label" :title="title ?? label">
      {{ label }}
      <span v-if="mixed" class="settings-mixed">混合</span>
    </span>
    <div class="settings-item__control">
      <slot />
    </div>
  </div>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/settings-item.css'

  withDefaults(
    defineProps<{
      label?: string
      title?: string
      mixed?: boolean
      /** 标签列宽；默认 96px。 */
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
