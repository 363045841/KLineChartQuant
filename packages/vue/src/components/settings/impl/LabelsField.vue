<!-- 图元标签：区块标题由图元字段行提供；内部只维护目标、文字与位置。 -->
<template>
  <div v-if="drawing" class="labels-field">
    <SettingsRow v-if="targets.length > 1" label="目标" label-width="48px" :inset="false">
      <SettingsSelect
        :value="target ?? ''"
        :options="targetOptions"
        @update="setTarget"
      />
    </SettingsRow>

    <SettingsRow layout="block" :inset="false">
      <BaseTextarea
        v-model="draft"
        class="labels-field__text"
        maxlength="200"
        aria-label="图元文本"
        @change="commit()"
      />
    </SettingsRow>

    <SettingsRow label="位置" label-width="48px" :inset="false">
      <SettingsSelect :value="position" :options="POSITION_OPTIONS" @update="setPosition" />
    </SettingsRow>
  </div>
</template>

<script setup lang="ts">
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import type {
    DrawingLabelPosition,
    DrawingLabels,
    DrawingLabelTarget,
  } from '@363045841yyt/klinechart-core/engine/drawing'
  import {
    defaultLabelTarget,
    drawingLabelTargets,
  } from '@363045841yyt/klinechart-core/engine/drawing'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import { computed, ref, watch } from 'vue'
  import SettingsRow from './SettingsRow.vue'
  import SettingsSelect from './SettingsSelect.vue'

  const props = defineProps<{
    field?: unknown
    value?: unknown
    drawing?: DrawingObject
  }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const POSITION_OPTIONS = [
    { value: 'start', label: '靠左' },
    { value: 'center', label: '居中' },
    { value: 'end', label: '靠右' },
  ] as const

  const TARGET_NAMES: Partial<Record<DrawingLabelTarget, string>> = {
    line: '线条',
    horizontal: '水平线',
    vertical: '垂直线',
    top: '上边',
    right: '右边',
    bottom: '下边',
    left: '左边',
    inside: '内部',
    base: '基准线',
    opposite: '对侧线',
    median: '中线',
    upper: '上轨',
    lower: '下轨',
  }

  const targets = computed(() =>
    props.drawing
      ? drawingLabelTargets(props.drawing.kind, props.drawing.params as Record<string, unknown>)
      : [],
  )

  const selected = ref<DrawingLabelTarget | null>(null)
  const target = computed<DrawingLabelTarget | null>({
    get() {
      const chosen = selected.value
      if (chosen && targets.value.includes(chosen)) return chosen
      return (
        targets.value.find((item) => props.drawing?.labels?.[item]) ??
        defaultLabelTarget(
          props.drawing?.kind ?? 'trend-line',
          props.drawing?.params as Record<string, unknown> | undefined,
        ) ??
        null
      )
    },
    set(value) {
      selected.value = value
    },
  })

  const label = computed(() => (target.value ? props.drawing?.labels?.[target.value] : undefined))
  const draft = ref('')
  const position = ref<DrawingLabelPosition>('center')

  watch(
    [() => props.drawing?.id, target, () => label.value?.text, () => label.value?.position],
    () => {
      draft.value = label.value?.text.replaceAll('\\n', '\n') ?? ''
      position.value = label.value?.position ?? 'center'
    },
    { immediate: true },
  )

  const targetOptions = computed(() =>
    targets.value.map((item) => ({ value: item, label: labelTargetName(item) })),
  )

  /** 写入当前目标的文本与位置；空文本表示移除该目标。 */
  function commit(): void {
    const current = target.value
    if (!current || !props.drawing) return
    const next: DrawingLabels = { ...(props.drawing.labels ?? {}) }
    const text = draft.value.trim()
    if (text.length > 0) next[current] = { text: draft.value, position: position.value }
    else delete next[current]
    emit('update', next)
  }

  /** 位置变化只写已有文字，不凭空创建空标签。 */
  function setPosition(value: string): void {
    const next = value === 'start' || value === 'center' || value === 'end' ? value : 'center'
    if (next === position.value) return
    position.value = next
    if (draft.value.trim().length > 0) commit()
  }

  function setTarget(value: string): void {
    target.value = value as DrawingLabelTarget
  }

  /** 标签目标显示名：档位目标显示百分比，其余查表。 */
  function labelTargetName(item: DrawingLabelTarget): string {
    if (item.startsWith('level:')) {
      const ratio = Number(item.slice('level:'.length))
      return `${Number((ratio * 100).toPrecision(12))}%`
    }
    return TARGET_NAMES[item] ?? item
  }
</script>
