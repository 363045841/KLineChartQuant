<!-- 设置详情页统一返回头：返回按钮、身份图元、标题与右侧动作插槽。 -->
<template>
  <header class="settings-detail-header">
    <div class="settings-detail-header__identity">
      <BaseButton variant="ghost" size="icon-xs" :aria-label="backLabel" @click="emit('back')">
        <IconArrowLeft aria-hidden="true" />
      </BaseButton>
      <BaseGlyph :text="glyphText" />
      <h3 class="settings-detail-header__title">{{ title }}</h3>
    </div>
    <div v-if="$slots.actions" class="settings-detail-header__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
  import '@vue-src/components/settings/impl/settings-detail.css'

  import BaseGlyph from '@vue-src/components/common/BaseGlyph.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import { IconArrowLeft } from '@vue-src/icons/index.js'

  defineProps<{
    title: string
    glyphText: string
    backLabel: string
  }>()
  const emit = defineEmits<{ back: [] }>()
</script>
