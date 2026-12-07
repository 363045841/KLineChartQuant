<!-- 图元设置弹窗：完全由 Core 的 SettingsSchema 驱动，不再按 kind 手写控件。 -->
<template>
  <BaseModal
    :open="show"
    title="图元设置"
    size="sm"
    @update:open="!$event && emit('cancel')"
  >
    <template #tabs>
      <BaseTabs v-model="activeTab" :tabs="tabs" :panel-id="panelId" aria-label="图元设置" />
    </template>

    <div v-bind="panelAttrs" class="drawing-settings-body">
      <SettingsForm
        :fields="tabFields"
        :values="reading.values"
        :mixed="reading.mixed"
        :drawing="drawings[0]"
        :presets="presets"
        @update="onUpdate"
        @apply="onApply"
      />
    </div>

    <template #footer-start>
      <div class="template-actions">
        <BaseButton :disabled="busy || drawings.length !== 1" @click="openSaveTemplate">保存为模板</BaseButton>
        <DrawingTemplateMenu
          v-if="show"
          label="应用模板"
          :names="templateNames"
          :saved-name="savedName"
          :can-save="drawings.length === 1"
          :disabled="busy"
          @apply="applyTemplate"
          @save-existing="saveExistingTemplate"
          @remove="deleteTemplate"
        >
          <template #trigger="{ buttonProps }">
            <BaseButton v-bind="buttonProps" :disabled="busy">应用模板</BaseButton>
          </template>
        </DrawingTemplateMenu>
        <span class="template-error">{{ templateError }}</span>
      </div>
    </template>
    <template #footer-end>
      <BaseButton @click="emit('cancel')">取消</BaseButton>
      <BaseButton variant="primary" @click="emit('confirm')">确定</BaseButton>
    </template>

    <DrawingTemplateSaveDialog
      :show="savingTemplate && show"
      :busy="busy"
      :error="templateError"
      @close="savingTemplate = false"
      @save="saveTemplate"
    />
  </BaseModal>
</template>

<script setup lang="ts">
  import type { SettingsPatch, SettingsReading } from '@363045841yyt/klinechart-core'
  import { fieldsForTab, settingTabs } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import { useTabPanel } from '@vue-src/components/common/tabs/useTabPanel.js'
  import SettingsForm from '@vue-src/components/settings/impl/SettingsForm.vue'
  import { useCanvasDrawingTemplates } from '@vue-src/composables/chart/useCanvasDrawingTemplates.js'
  import { computed, onMounted, ref, watch } from 'vue'
  import DrawingTemplateMenu from './DrawingTemplateMenu.vue'
  import DrawingTemplateSaveDialog from './settings/DrawingTemplateSaveDialog.vue'

  const props = defineProps<{
    show: boolean
    /** 单选是完整设置；多选只保留全部图元共有的字段。 */
    drawings: readonly DrawingObject[]
    /** 控制器按当前数据源能力投影后的设置读取结果。 */
    reading: SettingsReading
  }>()

  const emit = defineEmits<{
    preview: [patch: SettingsPatch]
    confirm: []
    cancel: []
  }>()

  const tabs = computed(() => settingTabs(props.reading.schema.fields))
  const activeTab = ref('')
  const tabFields = computed(() => fieldsForTab(props.reading.schema.fields, activeTab.value))
  /** 预设只服务单选；多选的共有 schema 不展示动作。 */
  const presets = computed(() =>
    props.drawings.length === 1
      ? (props.reading.schema.presets ?? []).filter(
          (preset) => preset.tab === undefined || preset.tab === activeTab.value,
        )
      : [],
  )
  const { panelId, panelAttrs } = useTabPanel(() => activeTab.value)

  watch(
    () => props.reading,
    () => {
      if (!tabs.value.some((tab) => tab.id === activeTab.value)) {
        activeTab.value = tabs.value[0]?.id ?? ''
      }
    },
    { immediate: true },
  )

  const {
    names: templateNames,
    busy,
    error: templateError,
    savedName,
    showSave: savingTemplate,
    reload: reloadTemplates,
    openSave: openSaveTemplate,
    apply: applyTemplate,
    save: saveTemplate,
    saveExisting: saveExistingTemplate,
    remove: deleteTemplate,
  } = useCanvasDrawingTemplates(computed(() => props.drawings), (patch) => emit('preview', patch))

  /** 写入单个字段：预览立即生效，历史由确认时统一提交。 */
  function onUpdate(path: string, value: unknown): void {
    emit('preview', { [path]: value })
  }

  /** 预设一次写入整份 patch，和字段编辑走同一条预览/确认事务。 */
  function onApply(patch: SettingsPatch): void {
    emit('preview', patch)
  }

  watch(
    () => props.show,
    (show) => {
      if (show) {
        savingTemplate.value = false
        void reloadTemplates()
      }
    },
  )
  watch(
    () => props.drawings[0]?.kind,
    () => {
      savingTemplate.value = false
      void reloadTemplates()
    },
  )
  onMounted(() => {
    if (props.show) void reloadTemplates()
  })
</script>

<style scoped>
  .drawing-settings-body {
    min-height: 180px;
  }

  .template-actions {
    display: flex;
    align-items: center;
    gap: var(--klc-spacing-sm);
    min-inline-size: 0;
  }

  .template-error {
    min-inline-size: 0;
    overflow: hidden;
    color: var(--klc-color-ui-danger);
    font-size: var(--klc-typography-font-size-sm);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
