<!-- 通用设置单行：控件与布局都由注册表决定，渲染层不再按具体 kind 分支。 -->
<template>
  <SettingsItemTarget
    class="settings-field"
    :class="{ 'settings-field--disabled': field.disabled }"
    :item-id="field.path"
    :inert="field.disabled ? true : undefined"
    :aria-disabled="field.disabled ? 'true' : undefined"
  >
    <SettingsSection v-if="isSection" :label="field.label" :title="field.tooltip" :mixed="mixed">
      <component
        :is="control.component"
        :value="value"
        v-bind="controlProps"
        @update="(next: unknown) => emit('update', next)"
      />
    </SettingsSection>
    <component
      v-else-if="isCheckbox"
      :is="control.component"
      :value="value"
      v-bind="controlProps"
      @update="(next: unknown) => emit('update', next)"
    />
    <SettingsRow v-else :label="field.label" :title="field.tooltip" :mixed="mixed">
      <component
        :is="control.component"
        :value="value"
        v-bind="controlProps"
        @update="(next: unknown) => emit('update', next)"
      />
    </SettingsRow>
  </SettingsItemTarget>
</template>

<script setup lang="ts">
  import type { SettingField } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import { computed } from 'vue'
  import { SETTINGS_CONTROLS } from './controls.js'
  import SettingsItemTarget from './SettingsItemTarget.vue'
  import SettingsRow from './SettingsRow.vue'
  import SettingsSection from './SettingsSection.vue'

  const props = withDefaults(
    defineProps<{
      field: SettingField
      value: unknown
      mixed?: boolean
      drawing?: DrawingObject
    }>(),
    { mixed: false },
  )

  const emit = defineEmits<{ update: [value: unknown] }>()

  const control = computed(() => SETTINGS_CONTROLS[props.field.kind])
  const isSection = computed(() => control.value.layout === 'section')
  const isCheckbox = computed(() => control.value.layout === 'checkbox')
  const controlProps = computed(() => ({
    ...(control.value.field === false ? {} : { field: props.field }),
    ...(control.value.drawing ? { drawing: props.drawing } : {}),
    ...(control.value.layout === 'checkbox' ? { mixed: props.mixed } : {}),
  }))
</script>
