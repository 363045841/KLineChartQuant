<!-- 图元设置弹窗：Navigator 页面按语义图标展示，所有修改即时提交为历史步骤。 -->
<template>
  <NavigatorDialog
    class="drawing-settings-dialog settings-scope"
    :open="open"
    :groups="pageGroups"
    :target="target"
    :default-page="defaultPage"
    title="图元设置"
    back-label="返回"
    close-label="关闭"
    search-placeholder="搜索图元设置..."
    search-empty-label="未找到匹配的设置项"
    @select="selectTarget"
    @back="back"
    @close="close"
  >
    <template #detail="{ page }">
      <div :data-drawing-settings-page="page.id">
        <SettingsForm
          :fields="tabFields"
          :values="reading.values"
          :mixed="reading.mixed"
          :drawing="drawings[0]"
          :presets="presets"
          @update="onUpdate"
          @apply="onApply"
        />
        <DrawingTemplateSaveDialog
          :show="savingTemplate && open"
          :busy="busy"
          :error="templateError"
          @close="savingTemplate = false"
          @save="saveTemplate"
        />
      </div>
    </template>

    <template #footer-start>
      <div class="drawing-settings__actions">
        <BaseButton variant="link" size="sm" :disabled="busy || drawings.length !== 1" @click="openSaveTemplate">
          保存为模板
        </BaseButton>
        <DrawingTemplateMenu
          v-if="open"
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
            <BaseButton v-bind="buttonProps" variant="link" size="sm" :disabled="busy">应用模板</BaseButton>
          </template>
        </DrawingTemplateMenu>
        <span class="drawing-settings__error">{{ templateError }}</span>
      </div>
    </template>
  </NavigatorDialog>
</template>

<script setup lang="ts">
  import type { SettingsPatch, SettingsReading } from '@363045841yyt/klinechart-core'
  import { DRAWING_SETTING_TAB, fieldsForTab, settingTabs } from '@363045841yyt/klinechart-core'
  import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import NavigatorDialog from '@vue-src/components/common/navigation/NavigatorDialog.vue'
  import type {
    NavigatorGroup,
    NavigatorTarget,
  } from '@vue-src/components/common/navigation/types.js'
  import SettingsForm from '@vue-src/components/settings/impl/SettingsForm.vue'
  import { useCanvasDrawingTemplates } from '@vue-src/composables/chart/useCanvasDrawingTemplates.js'
  import { useNavigationService } from '@vue-src/features/navigation/index.js'
  import {
    IconAdjustmentsHorizontal,
    IconAlignLeft,
    IconCrosshair,
    IconEye,
    IconPalette,
  } from '@vue-src/icons/index.js'
  import type { Component } from 'vue'
  import { computed, onMounted, watch } from 'vue'
  import DrawingTemplateMenu from './DrawingTemplateMenu.vue'
  import DrawingTemplateSaveDialog from './settings/DrawingTemplateSaveDialog.vue'

  const props = defineProps<{
    /** 选中图元集合；多选只展示全部图元共有字段。 */
    drawings: readonly DrawingObject[]
    /** 当前图元的设置投影；字段读取只在这里发生。 */
    reading: SettingsReading
  }>()

  const emit = defineEmits<{ apply: [patch: SettingsPatch] }>()

  /** 每个图元设置 Navigators 页面使用唯一的语义图标。 */
  const PAGE_ICONS: Readonly<Record<string, Component>> = {
    [DRAWING_SETTING_TAB.params]: IconAdjustmentsHorizontal,
    [DRAWING_SETTING_TAB.text]: IconAlignLeft,
    [DRAWING_SETTING_TAB.style]: IconPalette,
    [DRAWING_SETTING_TAB.points]: IconCrosshair,
    [DRAWING_SETTING_TAB.visibility]: IconEye,
  }

  const navigation = useNavigationService()
  const layer = computed(() => {
    for (let index = navigation.layers.value.length - 1; index >= 0; index -= 1) {
      const current = navigation.layers.value[index]
      if (current?.kind === 'drawingSettings') return current
    }
    return undefined
  })
  const open = computed(() => layer.value !== undefined)
  const target = computed<NavigatorTarget | null>(() => layer.value?.target ?? null)
  const tabs = computed(() => settingTabs(props.reading.schema.fields))
  const defaultPage = computed(() => tabs.value[0]?.id ?? '')
  const activeTab = computed(() => target.value?.page ?? defaultPage.value)
  const tabFields = computed(() => fieldsForTab(props.reading.schema.fields, activeTab.value))
  const presets = computed(() =>
    props.drawings.length === 1
      ? (props.reading.schema.presets ?? []).filter(
          (preset) => preset.tab === undefined || preset.tab === activeTab.value,
        )
      : [],
  )
  /** 每个设置页面必须显式声明图标，缺失时直接失败而不是回退到占位图标。 */
  function pageIcon(id: string): Component {
    const icon = PAGE_ICONS[id]
    if (!icon) throw new Error(`Missing drawing settings page icon: ${id}`)
    return icon
  }

  const pageGroups = computed<readonly NavigatorGroup[]>(() => [
    {
      id: 'drawing-settings',
      label: '图元设置',
      pages: tabs.value.map((tab) => ({
        id: tab.id,
        label: tab.label,
        icon: pageIcon(tab.id),
        keywords: [tab.label],
        items: fieldsForTab(props.reading.schema.fields, tab.id).map((field) => ({
          id: field.path,
          label: field.label,
          keywords: [field.label],
        })),
      })),
    },
  ])

  /** 压入图元设置页面目标，保留当前 drawingId 与候选目标栈。 */
  function selectTarget(next: NavigatorTarget): void {
    const current = layer.value
    if (!current) return
    navigation.push({ kind: 'drawingSettings', drawingId: current.drawingId, target: next })
  }

  /** 从设置详情返回 Navigator 页面目录。 */
  function back(): void {
    if (target.value) navigation.pop()
  }

  /** 关闭图元设置层；修改已经即时提交，无需回滚。 */
  function close(): void {
    if (open.value) navigation.dismiss('drawingSettings')
  }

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
  } = useCanvasDrawingTemplates(
    computed(() => props.drawings),
    (patch) => emit('apply', patch),
  )

  /** 写入单个字段，立即提交一步设置历史。 */
  function onUpdate(path: string, value: unknown): void {
    emit('apply', { [path]: value })
  }

  /** 预设与模板同样立即写入整份 patch。 */
  function onApply(patch: SettingsPatch): void {
    emit('apply', patch)
  }

  watch(
    tabs,
    (next) => {
      const current = layer.value
      const page = target.value?.page
      if (current && page && !next.some((tab) => tab.id === page)) {
        navigation.replace({ kind: 'drawingSettings', drawingId: current.drawingId })
      }
    },
    { flush: 'post' },
  )

  watch(open, (value) => {
    if (!value) return
    savingTemplate.value = false
    void reloadTemplates()
  })
  watch(
    () => props.drawings[0]?.kind,
    () => {
      savingTemplate.value = false
      void reloadTemplates()
    },
  )
  onMounted(() => {
    if (open.value) void reloadTemplates()
  })
</script>

<style scoped>
  .drawing-settings__actions {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8);
    min-inline-size: 0;
  }

  .drawing-settings__error {
    min-inline-size: 0;
    overflow: hidden;
    color: var(--klc-color-ui-danger-text);
    font-size: var(--klc-text-12-font-size);
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
