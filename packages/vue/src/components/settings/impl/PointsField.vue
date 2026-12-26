<!-- 锚点坐标：每个锚点一行，价格与时间使用共享设置行和输入控件。 -->
<template>
  <div
    v-if="anchors.length"
    class="points-field"
    :class="{ 'points-field--price-only': priceOnly }"
  >
    <div v-for="(anchor, index) in anchors" :key="anchor.id" class="points-row">
      <span v-if="!priceOnly" class="points-row__index">#{{ index + 1 }}</span>
      <SettingsRow
        v-if="hasPrice(anchor)"
        class="points-row__cell"
        :label="priceOnly ? (POSITION_NAMES[index] ?? `价位 ${index + 1}`) : '价格'"
      >
        <SettingsNumber
          :value="priceOf(anchor)"
          step="any"
          :label="`坐标 ${index + 1} 价格`"
          @update="setPrice(index, $event)"
        />
      </SettingsRow>
      <SettingsRow
        v-if="!priceOnly && hasTime(anchor)"
        class="points-row__cell"
        label="时间"
      >
        <BaseInput
          type="datetime-local"
          :model-value="timeInput(anchor)"
          :aria-label="`坐标 ${index + 1} 时间`"
          @update:model-value="setTime(index, $event)"
        />
      </SettingsRow>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { PersistedDrawingAnchor } from '@363045841yyt/klinechart-core/engine/drawing'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import { computed } from 'vue'
  import SettingsNumber from './SettingsNumber.vue'
  import SettingsRow from './SettingsRow.vue'

  const props = defineProps<{
    field?: { kind: string }
    value?: unknown
  }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const POSITION_NAMES = ['入场价', '止损价', '目标价'] as const
  const priceOnly = computed(() => props.field?.kind === 'positionLevels')
  const anchors = computed(() =>
    Array.isArray(props.value) ? (props.value as PersistedDrawingAnchor[]) : [],
  )

  function hasPrice(anchor: PersistedDrawingAnchor): boolean {
    return anchor.type !== 'vertical'
  }

  function hasTime(anchor: PersistedDrawingAnchor): boolean {
    return anchor.type !== 'horizontal'
  }

  function priceOf(anchor: PersistedDrawingAnchor): number {
    return anchor.type === 'vertical' ? 0 : anchor.price
  }

  /** 时间戳转 datetime-local；脚本索引锚点没有时间时留空。 */
  function timeInput(anchor: PersistedDrawingAnchor): string {
    const time = anchor.type === 'horizontal' ? undefined : anchor.time
    if (typeof time !== 'number' || !Number.isFinite(time)) return ''
    const date = new Date(time)
    const pad = (value: number): string => String(value).padStart(2, '0')
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
  }

  /** 只改目标锚点，其余锚点保持原样。 */
  function replace(index: number, anchor: PersistedDrawingAnchor): void {
    emit(
      'update',
      anchors.value.map((item, current) => (current === index ? anchor : item)),
    )
  }

  function setPrice(index: number, price: number): void {
    const anchor = anchors.value[index]
    if (!anchor || !Number.isFinite(price) || anchor.type === 'vertical') return
    replace(index, { ...anchor, price })
  }

  function setTime(index: number, value: string): void {
    const anchor = anchors.value[index]
    if (!anchor || anchor.type === 'horizontal' || value === '') return
    const time = new Date(value).getTime()
    if (!Number.isFinite(time)) return
    replace(index, { ...anchor, time })
  }
</script>

<style scoped>
  .points-field {
    --settings-label-inline-size: calc(var(--klc-space-32) + var(--klc-space-4));

    display: flex;
    flex-direction: column;
    gap: var(--settings-stack-gap);
    min-inline-size: 0;
  }

  .points-field--price-only {
    --settings-label-inline-size: var(--klc-space-48);
  }

  .points-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) minmax(0, 1.2fr);
    align-items: center;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .points-row__index {
    color: var(--klc-color-ui-muted);
  }

  /* 坐标编辑器是表单型网格，价格与时间输入占满各自单元格。 */
  .points-row__cell :deep(.settings-item__control) {
    --form-control-inline-size: 100%;
  }

  .points-row__cell :deep(.form-control) {
    min-inline-size: 0;
  }
</style>
