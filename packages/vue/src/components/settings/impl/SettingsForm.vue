<!-- 通用设置表单：按 schema 顺序渲染字段，分组只来自声明，条件显隐实时生效。 -->
<template>
  <div class="settings-form">
    <template v-for="entry in rows" :key="entry.field.path">
      <div v-if="entry.heading" class="settings-form__heading">{{ entry.heading }}</div>
      <SettingsFieldRow
        :field="entry.field"
        :value="values[entry.field.path]"
        :mixed="mixed.has(entry.field.path)"
        :drawing="drawing"
        @update="(value) => emit('update', entry.field.path, value)"
      />
    </template>
    <p v-if="rows.length === 0" class="settings-form__empty">没有可编辑项</p>
  </div>
</template>

<script setup lang="ts">
  import type { SettingField, SettingsValues } from '@363045841yyt/klinechart-core'
  import { settingVisible } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import { computed } from 'vue'
  import SettingsFieldRow from './SettingsFieldRow.vue'
  import '@vue-src/components/common/settings-item.css'
  import '@vue-src/components/settings/impl/settings-form.css'

  const props = withDefaults(
    defineProps<{
      fields: readonly SettingField[]
      values: SettingsValues
      mixed?: ReadonlySet<string>
      drawing?: DrawingObject
    }>(),
    { mixed: () => new Set<string>() },
  )

  const emit = defineEmits<{
    update: [path: string, value: unknown]
  }>()

  interface RowEntry {
    field: SettingField
    heading: string | null
  }

  /** 只保留条件通过的字段；分组标题跟随字段顺序，不在 UI 里另建分组表。 */
  const rows = computed<RowEntry[]>(() => {
    const visible = props.fields.filter((field) => settingVisible(field, props.values))
    const entries: RowEntry[] = []
    let lastGroup: string | null = null
    for (const field of visible) {
      const group = field.group ?? null
      const heading = group !== null && group !== lastGroup ? group : null
      if (group !== null) lastGroup = group
      entries.push({ field, heading })
    }
    return entries
  })
</script>
