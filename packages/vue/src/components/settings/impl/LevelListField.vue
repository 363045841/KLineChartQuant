<!-- 档位列表：所有单元格来自共享控件，标签能力与布局由字段声明。 -->
<template>
  <div
    class="level-list"
    :class="`level-list--${field.level.layout}`"
  >
    <div v-for="(level, index) in levels" :key="index" class="level-row">
      <ToggleSwitch
        class="level-row__enabled"
        size="compact"
        :model-value="level.enabled"
        :label="`启用档位 ${index + 1}`"
        @update:model-value="patchLevel(index, { enabled: $event })"
      />
      <BaseInput
        v-if="field.level.labelEditable"
        class="level-row__label"
        :model-value="level.label ?? ''"
        :aria-label="`档位 ${index + 1} 标签`"
        @update:model-value="patchLevel(index, { label: $event })"
      />
      <SettingsNumber
        class="level-row__ratio"
        :value="level.ratio"
        step="any"
        :label="`档位 ${index + 1} 比例`"
        @update="patchLevel(index, { ratio: $event })"
      />
      <ColorPicker
        :model-value="level.color"
        :label="`档位 ${index + 1} 颜色`"
        @update:model-value="patchLevel(index, { color: $event })"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { LevelListSettingField } from '@363045841yyt/klinechart-core'
  import type { DrawingLevel } from '@363045841yyt/klinechart-core/engine/drawing'
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import BaseInput from '@vue-src/components/common/form/BaseInput.vue'
  import ToggleSwitch from '@vue-src/components/common/form/ToggleSwitch.vue'
  import { computed } from 'vue'
  import SettingsNumber from './SettingsNumber.vue'

  /** 编辑器同时服务几何档位与带文字档位；没有 label 的档位不渲染输入。 */
  type LevelValue = DrawingLevel & { readonly label?: string }

  const props = defineProps<{
    field: LevelListSettingField
    value: readonly LevelValue[]
  }>()

  const emit = defineEmits<{ update: [levels: LevelValue[]] }>()

  const levels = computed(() => props.value)

  /** 只替换目标档位，保持其余档位与顺序不变。 */
  function patchLevel(index: number, patch: Partial<LevelValue>): void {
    emit(
      'update',
      levels.value.map((level, current) => (current === index ? { ...level, ...patch } : level)),
    )
  }
</script>
