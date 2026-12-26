<!-- 通用设置表单：按 schema 顺序渲染字段，分组只来自声明，条件显隐实时生效。 -->
<template>
  <div class="settings-page">
    <section v-if="presets.length > 0" class="settings-group">
      <SettingsRow label="预设">
        <div class="settings-presets">
          <BaseButton
            v-for="preset in presets"
            :key="preset.id"
            variant="chip"
            :aria-pressed="isPresetActive(preset)"
            @click="emit('apply', preset.patch)"
          >
            {{ preset.label }}
          </BaseButton>
        </div>
      </SettingsRow>
    </section>
    <section v-for="group in groups" :key="group.id" class="settings-group">
      <div v-if="group.heading" class="settings-group-title">{{ group.heading }}</div>
      <SettingsFieldRow
        v-for="field in group.fields"
        :key="field.path"
        :field="field"
        :value="values[field.path]"
        :mixed="mixed.has(field.path)"
        :drawing="drawing"
        @update="(value) => emit('update', field.path, value)"
      />
    </section>
    <p v-if="groups.length === 0 && presets.length === 0" class="settings-empty">没有可编辑项</p>
  </div>
</template>

<script setup lang="ts">
  import type {
    SettingField,
    SettingsPatch,
    SettingsPreset,
    SettingsValues,
  } from '@363045841yyt/klinechart-core'
  import { settingValuesEqual, settingVisible } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import '@vue-src/components/common/settings-item.css'
  import '@vue-src/components/settings/impl/settings-page.css'
  import { computed } from 'vue'
  import SettingsFieldRow from './SettingsFieldRow.vue'
  import SettingsRow from './SettingsRow.vue'

  const props = withDefaults(
    defineProps<{
      fields: readonly SettingField[]
      values: SettingsValues
      mixed?: ReadonlySet<string>
      drawing?: DrawingObject
      presets?: readonly SettingsPreset[]
    }>(),
    { mixed: () => new Set(), presets: () => [] },
  )

  const emit = defineEmits<{
    update: [path: string, value: unknown]
    apply: [patch: SettingsPatch]
  }>()

  interface FieldGroup {
    readonly id: string
    readonly heading: string | null
    fields: SettingField[]
  }

  /** 只保留条件通过的字段；连续同组字段进入同一分组，不在 UI 里另建分组表。 */
  const groups = computed<FieldGroup[]>(() => {
    const visible = props.fields.filter(
      (field) => !field.templateOnly && settingVisible(field, props.values),
    )
    const result: FieldGroup[] = []
    let lastGroup: string | null = null
    for (const field of visible) {
      const group = field.group ?? null
      if (group !== null && group !== lastGroup) {
        result.push({ id: `group-${result.length}`, heading: group, fields: [field] })
        lastGroup = group
      } else if (result.length > 0) {
        result[result.length - 1]!.fields.push(field)
      } else {
        result.push({ id: 'ungrouped', heading: null, fields: [field] })
      }
    }
    return result
  })

  /** 当前值命中预设的整份 patch 时高亮；多选混合值不会命中。 */
  function isPresetActive(preset: SettingsPreset): boolean {
    return Object.entries(preset.patch).every(([path, value]) =>
      settingValuesEqual(props.values[path], value),
    )
  }
</script>

<style scoped>
  .settings-presets {
    display: flex;
    flex-wrap: wrap;
    gap: var(--klc-space-4);
    min-inline-size: 0;
  }
</style>
