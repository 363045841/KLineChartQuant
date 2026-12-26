<!-- 图元标签：目标、可用位置与上下侧全部来自形状声明的 spec。 -->
<template>
  <div v-if="drawing" class="labels-field">
    <SettingsRow v-if="targets.length > 1" label="目标">
      <SettingsSelect :value="target ?? ''" :options="targetOptions" @update="setTarget" />
    </SettingsRow>

    <SettingsSection>
      <BaseTextarea
        :model-value="text"
        class="labels-field__text"
        maxlength="200"
        aria-label="图元文本"
        @update:model-value="setText"
      />
    </SettingsSection>

    <SettingsRow label="位置">
      <SettingsSelect :value="position" :options="positionOptions" @update="setPosition" />
    </SettingsRow>

    <SettingsRow v-if="supportsSide" label="侧">
      <SettingsSelect :value="side" :options="SIDE_OPTIONS" @update="setSide" />
    </SettingsRow>
  </div>
</template>

<script setup lang="ts">
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import type {
    DrawingLabelPosition,
    DrawingLabelSide,
    DrawingLabelTarget,
    DrawingLabelTargetSpec,
  } from '@363045841yyt/klinechart-core/engine/drawing'
  import { drawingLabelSpecs } from '@363045841yyt/klinechart-core/engine/drawing'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import { computed, ref } from 'vue'
  import SettingsRow from './SettingsRow.vue'
  import SettingsSection from './SettingsSection.vue'
  import SettingsSelect from './SettingsSelect.vue'

  const props = defineProps<{
    value?: unknown
    drawing?: DrawingObject
  }>()
  const emit = defineEmits<{ update: [value: unknown] }>()

  const POSITION_OPTIONS = [
    { value: 'start', label: '靠左' },
    { value: 'center', label: '居中' },
    { value: 'end', label: '靠右' },
  ] as const

  const SIDE_OPTIONS = [
    { value: 'above', label: '上方' },
    { value: 'below', label: '下方' },
  ] as const

  const params = computed(() => props.drawing?.params ?? {})
  const specs = computed<readonly DrawingLabelTargetSpec[]>(() =>
    props.drawing ? drawingLabelSpecs(props.drawing.kind, params.value) : [],
  )
  const targets = computed(() => specs.value.map((spec) => spec.id))
  const labels = computed(() => (props.value ?? {}) as NonNullable<DrawingObject['labels']>)
  const selected = ref<DrawingLabelTarget | null>(null)
  const target = computed<DrawingLabelTarget | null>({
    get() {
      const chosen = selected.value
      if (chosen && targets.value.includes(chosen)) return chosen
      return (
        targets.value.find((item) => labels.value[item]) ??
        specs.value.find((spec) => spec.default)?.id ??
        targets.value[0] ??
        null
      )
    },
    set(value) {
      selected.value = value
    },
  })

  const currentSpec = computed(() => specs.value.find((spec) => spec.id === target.value))
  const positionOptions = computed(() => {
    const allowed = currentSpec.value?.positions
    return allowed
      ? POSITION_OPTIONS.filter((option) => allowed.includes(option.value))
      : POSITION_OPTIONS
  })
  const supportsSide = computed(() => currentSpec.value?.side === true)
  const label = computed(() => (target.value ? labels.value[target.value] : undefined))
  const text = computed(() => label.value?.text.replaceAll('\\n', '\n') ?? '')
  const position = computed(() => label.value?.position ?? 'center')
  const side = computed(() => label.value?.side ?? 'above')

  const targetOptions = computed(() =>
    specs.value.map((spec) => ({
      value: spec.id,
      label: typeof spec.name === 'function' ? spec.name(params.value) : spec.name,
    })),
  )

  /** 写入当前目标的文本、位置与上下侧；空文本表示移除该目标。 */
  function setText(value: string): void {
    const current = target.value
    if (!current || !props.drawing) return
    const next = { ...labels.value }
    if (value.trim().length > 0) {
      next[current] = {
        text: value,
        position: position.value,
        ...(supportsSide.value ? { side: side.value } : {}),
      }
    } else delete next[current]
    emit('update', next)
  }

  /** 位置变化只写已有文字，不凭空创建空标签。 */
  function setPosition(value: string): void {
    if (!POSITION_OPTIONS.some((option) => option.value === value)) return
    setLabelField({ position: value as DrawingLabelPosition })
  }

  function setSide(value: string): void {
    if (!SIDE_OPTIONS.some((option) => option.value === value)) return
    setLabelField({ side: value as DrawingLabelSide })
  }

  function setLabelField(patch: {
    position?: DrawingLabelPosition
    side?: DrawingLabelSide
  }): void {
    const current = target.value
    if (!current || !props.drawing || !label.value) return
    const next = {
      ...labels.value,
      [current]: { ...label.value, ...patch },
    }
    emit('update', next)
  }

  function setTarget(value: string): void {
    const chosen = targets.value.find((item) => item === value)
    if (chosen) target.value = chosen
  }
</script>

<style scoped>
  .labels-field {
    --settings-label-inline-size: var(--klc-space-48);

    display: flex;
    flex-direction: column;
    gap: var(--settings-stack-gap);
    min-inline-size: 0;
  }

  .labels-field__text {
    width: 100%;
  }
</style>
