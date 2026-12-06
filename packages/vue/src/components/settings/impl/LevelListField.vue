<!-- 档位列表：启用、标签、比例与颜色，所有可档位图元共用。 -->
<template>
  <div class="level-list">
    <div v-for="(level, index) in levels" :key="index" class="level-row">
      <input
        type="checkbox"
        class="level-row__enabled"
        :checked="level.enabled"
        aria-label="启用档位"
        @change="patchLevel(index, { enabled: checkedValue($event) })"
      />
      <input
        class="level-row__label"
        :value="level.label"
        aria-label="档位标签"
        @change="patchLevel(index, { label: stringValue($event) })"
      />
      <input
        class="level-row__ratio"
        type="number"
        step="0.001"
        :value="level.ratio"
        :disabled="!ratioEditable"
        aria-label="档位比例"
        @change="patchLevel(index, { ratio: numberValue($event) })"
      />
      <ColorPicker
        :model-value="level.color"
        label="档位颜色"
        @update:model-value="patchLevel(index, { color: $event })"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import type { DrawingLevel } from '@363045841yyt/klinechart-core/engine/drawing'
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import { computed } from 'vue'

  const props = defineProps<{
    field: SettingField
    value: readonly DrawingLevel[]
    drawing?: unknown
  }>()

  const emit = defineEmits<{ update: [levels: DrawingLevel[]] }>()

  const levels = computed(() => props.value)
  const ratioEditable = computed(() => props.field.ratioEditable !== false)

  /** 只替换目标档位，保持其余档位与顺序不变。 */
  function patchLevel(index: number, patch: Partial<DrawingLevel>): void {
    emit(
      'update',
      levels.value.map((level, current) => (current === index ? { ...level, ...patch } : level)),
    )
  }

  function stringValue(event: Event): string {
    return (event.target as HTMLInputElement).value
  }

  function numberValue(event: Event): number {
    return Number((event.target as HTMLInputElement).value)
  }

  function checkedValue(event: Event): boolean {
    return (event.target as HTMLInputElement).checked
  }
</script>
