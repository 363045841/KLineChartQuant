<!-- 区块字段：标题独占一行，编辑器占满下一行；与单行设置行是两种结构，不共用行布局。 -->
<template>
  <div class="settings-section">
    <span v-if="label" class="form-label" :title="title ?? label">
      {{ label }}
      <span v-if="mixed" class="settings-mixed">混合</span>
    </span>
    <div class="settings-section__body">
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
    }>(),
    { label: '', title: '', mixed: false },
  )
</script>
