<!-- 锚点点位：每个锚点一行，价格与时间使用共享设置行和输入控件。 -->
<template>
  <div v-if="drawing" class="points-field">
    <div v-for="(anchor, index) in anchors" :key="anchor.id" class="points-row">
      <span class="points-row__index">#{{ index + 1 }}</span>
      <SettingsRow
        v-if="hasPrice(anchor)"
        class="points-row__cell"
        label="价格"
        label-width="36px"
        :inset="false"
      >
        <input
          class="form-control"
          type="number"
          step="any"
          :value="priceOf(anchor)"
          :aria-label="`点位 ${index + 1} 价格`"
          @change="setPrice(index, numberValue($event))"
        />
      </SettingsRow>
      <SettingsRow
        v-if="hasTime(anchor)"
        class="points-row__cell"
        label="时间"
        label-width="36px"
        :inset="false"
      >
        <input
          class="form-control"
          type="datetime-local"
          :value="timeInput(anchor)"
          :aria-label="`点位 ${index + 1} 时间`"
          @change="setTime(index, stringValue($event))"
        />
      </SettingsRow>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import type { PersistedDrawingAnchor } from '@363045841yyt/klinechart-core/engine/drawing'
  import { computed } from 'vue'
  import SettingsRow from './SettingsRow.vue'

  const props = defineProps<{
    field?: unknown
    value?: unknown
    drawing?: DrawingObject
  }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const anchors = computed(() => props.drawing?.anchors ?? [])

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

  function stringValue(event: Event): string {
    return (event.target as HTMLInputElement).value
  }

  function numberValue(event: Event): number {
    return (event.target as HTMLInputElement).valueAsNumber
  }
</script>
