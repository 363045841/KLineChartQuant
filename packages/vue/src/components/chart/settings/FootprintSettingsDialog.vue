<!-- 足迹图独立设置弹窗：复用设置行外观，以草稿提供确定、取消与局部重置。 -->
<template>
  <BaseModal
    :open="open"
    title="足迹图设置"
    @update:open="emit('update:open', $event)"
  >
    <div class="settings-body">
      <SettingsFieldRow
        v-for="item in items"
        :key="item.path"
        :field="item"
        :value="readSetting(settings, item.path)"
        :mixed="false"
        @update="writeSetting(settings, item.path, $event)"
      />
    </div>
    <template #footer-start>
      <BaseButton @click="reset">重置</BaseButton>
    </template>
    <template #footer-end>
      <BaseButton @click="emit('update:open', false)">取消</BaseButton>
      <BaseButton variant="primary" @click="emit('confirm', snapshot())">确定</BaseButton>
    </template>
  </BaseModal>
</template>

<script setup lang="ts">
  import '@vue-src/components/common/settings-item.css'

  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import { readSetting, writeSetting } from '@363045841yyt/klinechart-core/config'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import SettingsFieldRow from '@vue-src/components/settings/impl/SettingsFieldRow.vue'
  import { useFootprintSettings } from '@vue-src/composables/chart/useFootprintSettings.js'

  const props = defineProps<{ open: boolean; initialSettings: ChartSettings }>()
  const emit = defineEmits<{
    'update:open': [value: boolean]
    confirm: [settings: ChartSettings]
  }>()
  const { settings, items, reset, snapshot } = useFootprintSettings(
    () => props.open,
    () => props.initialSettings,
  )
</script>
