<!-- K 线级别选择器：选项由当前品种能力声明与收藏动态生成，不再依赖全局周期表。 -->
<template>
  <KLineOptionPicker
    title="周期"
    favorites-label="收藏级别"
    :options="options"
    :supported="supportedLevels"
    :model-value="modelValue"
    :favorites="favorites"
    @update:model-value="emit('update:modelValue', $event)"
  />
</template>

<script setup lang="ts">
  import { useKLineLevelFavorites } from '@vue-src/composables/chart/useKLineLevelFavorites.js'
  import { computed } from 'vue'
  import KLineOptionPicker from './KLineOptionPicker.vue'
  import { buildKLineLevelOptions, type KLineLevel } from './kLineLevel'

  const props = defineProps<{
    modelValue?: string
    supportedLevels?: ReadonlyArray<KLineLevel>
  }>()

  const emit = defineEmits<{
    (e: 'update:modelValue', level: KLineLevel): void
  }>()

  const favorites = useKLineLevelFavorites()
  const options = computed(() =>
    buildKLineLevelOptions(props.supportedLevels ?? [], favorites.favoriteOptions.value),
  )
</script>
