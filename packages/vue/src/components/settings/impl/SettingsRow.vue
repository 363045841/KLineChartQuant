<!-- 设置行布局原语：inline 为标签左/控件右，block 为区块标题 + 全宽控件。 -->
<template>
  <div
    class="settings-item"
    :class="{
      'settings-item--block': layout === 'block',
      'settings-item--flat': !inset,
    }"
    :style="labelWidth ? { '--settings-label-width': labelWidth } : undefined"
  >
    <span v-if="label" class="settings-item__label" :title="title ?? label">
      {{ label }}
      <span v-if="mixed" class="settings-item__mixed">混合</span>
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
      layout?: 'inline' | 'block'
      /** 复杂编辑器内部的子行不应再消费弹窗横向 inset。 */
      inset?: boolean
      mixed?: boolean
      /** inline 行标签列宽；默认 96px。 */
      labelWidth?: string
    }>(),
    {
      label: '',
      title: '',
      layout: 'inline',
      inset: true,
      mixed: false,
      labelWidth: '',
    },
  )
</script>
