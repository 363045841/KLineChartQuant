<!-- 周期可见性：模式与参考周期在同一行内完成，不再拆出“模式”子标题。 -->
<template>
  <div class="timeframe-field">
    <div class="timeframe-field__mode">
      <SettingsSelect :value="mode" :options="MODE_OPTIONS" fill @update="setMode" />
    </div>
    <BaseInput
      v-if="mode !== 'all'"
      class="timeframe-field__period"
      :model-value="period"
      placeholder="例如 1D"
      aria-label="参考周期"
      @update:model-value="setPeriod"
    />
  </div>
</template>

<script setup lang="ts">
  import type { DrawingTimeframeVisibility } from '@363045841yyt/klinechart-core/engine/drawing'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { computed } from 'vue'
  import SettingsSelect from './SettingsSelect.vue'

  const MODE_OPTIONS = [
    { value: 'all', label: '全部周期' },
    { value: 'above', label: '当前周期及以上' },
    { value: 'below', label: '当前周期及以下' },
    { value: 'current', label: '仅当前周期' },
  ] as const

  const props = defineProps<{
    value?: unknown
  }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const visibility = computed<DrawingTimeframeVisibility>(() => {
    const value = props.value
    if (value && typeof value === 'object' && 'mode' in value) {
      const record = value as Record<string, unknown>
      if (
        (record.mode === 'above' || record.mode === 'below' || record.mode === 'current') &&
        typeof record.period === 'string'
      ) {
        return { mode: record.mode, period: record.period }
      }
    }
    return { mode: 'all' }
  })

  const mode = computed(() => visibility.value.mode)
  const period = computed(() => (visibility.value.mode === 'all' ? '' : visibility.value.period))

  /** 切换到全周期时丢弃参考周期；其余模式必须带周期。 */
  function setMode(value: string): void {
    if (value === 'all') {
      emit('update', { mode: 'all' })
      return
    }
    if (value === 'above' || value === 'below' || value === 'current') {
      emit('update', { mode: value, period: period.value || '1D' })
    }
  }

  function setPeriod(value: string): void {
    if (mode.value === 'all' || value.length === 0) return
    emit('update', { mode: mode.value, period: value })
  }
</script>

<style scoped>
  .timeframe-field {
    display: flex;
    flex: 1;
    align-items: center;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .timeframe-field__mode {
    flex: 1 1 0;
    min-inline-size: 0;
  }

  .timeframe-field__period {
    flex: 0 0 var(--settings-inline-input-inline-size);
  }
</style>
