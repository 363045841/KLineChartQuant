<template>
  <BaseModal
    :open="show"
    title="图元设置"
    size="sm"
    @update:open="!$event && emit('close')"
  >
    <template #tabs>
      <BaseTabs v-model="activeTab" :tabs="tabs" :panel-id="panelId" aria-label="图元设置" />
    </template>
    <div v-bind="panelAttrs" class="drawing-settings-body">
      <template v-if="activeTab === 'style'">
        <div v-for="field in visibleStyleFields" :key="field" class="color-row">
          <span>{{ drawingColorFields[field].label }}</span>
          <ColorPicker
            :model-value="drawingColorValue(field)"
            :label="drawingColorFields[field].label"
            @update:model-value="emit('updateStyle', { [field]: $event })"
          />
        </div>
      </template>
      <template v-else-if="activeTab === 'params'">
        <template v-for="field in paramFields" :key="field.key">
          <label v-if="field.kind === 'boolean'" class="param-row">
            <span>{{ field.label }}</span>
            <input
              type="checkbox"
              :checked="booleanParam(field.key)"
              @change="updateBoolean(field.key, checkedValue($event))"
            />
          </label>
          <label v-else-if="field.kind === 'number'" class="param-row">
            <span>{{ field.label }}</span>
            <input
              type="number"
              :min="field.min"
              :max="field.max"
              :step="field.step"
              :value="numberParam(field.key)"
              @change="updateNumber(field.key, numberValue($event))"
            />
          </label>
          <div v-else class="level-list">
            <div class="param-heading">{{ field.label }}</div>
            <div v-for="(level, index) in levelsOf(field.key)" :key="index" class="level-row">
              <input
                type="checkbox"
                class="level-row__enabled"
                :checked="level.enabled"
                aria-label="启用档位"
                @change="updateLevel(field.key, index, { enabled: checkedValue($event) })"
              />
              <input
                class="level-row__label"
                :value="level.label"
                aria-label="档位标签"
                @change="updateLevel(field.key, index, { label: stringValue($event) })"
              />
              <input
                class="level-row__ratio"
                type="number"
                step="0.001"
                :value="level.ratio"
                :disabled="!field.ratioEditable"
                aria-label="档位比例"
                @change="updateLevel(field.key, index, { ratio: numberValue($event) })"
              />
              <ColorPicker
                :model-value="level.color"
                label="档位颜色"
                @update:model-value="updateLevel(field.key, index, { color: $event })"
              />
            </div>
          </div>
        </template>
      </template>
      <div v-else-if="textTarget" class="text-settings">
        <label v-if="textTargets.length > 1" class="text-row">
          <span>标注目标</span>
          <select v-model="textTarget" class="text-row__select">
            <option v-for="target in textTargets" :key="target" :value="target">
              {{ labelTargetName(target) }}
            </option>
          </select>
        </label>
        <label class="text-row">
          <span>文本</span>
          <BaseTextarea
            v-model="textDraft"
            class="text-row__field"
            maxlength="200"
            aria-label="图元文本"
            @change="updateText"
          />
        </label>
        <div class="text-alignment">
          <span>位置</span>
          <div class="text-alignment__options" role="group" aria-label="文本位置">
            <BaseTooltip
              v-for="option in alignmentOptions"
              :key="option.position"
              :content="option.label"
              placement="top"
              trigger-display="contents"
            >
              <button
                type="button"
                :aria-label="option.label"
                :aria-pressed="textPosition === option.position"
                :class="{ 'is-active': textPosition === option.position }"
                @click="setTextPosition(option.position)"
              >
                <component :is="option.icon" aria-hidden="true" />
              </button>
            </BaseTooltip>
          </div>
        </div>
      </div>
    </div>
    <template #footer>
      <div class="template-actions">
        <BaseButton size="sm" :disabled="busy" @click="openSaveTemplate">保存为模板</BaseButton>
        <DrawingTemplateMenu
          v-if="show"
          label="应用模板"
          :names="templateNames"
          :can-save="true"
          :can-apply="templateFields.length > 0"
          :saved-name="savedName"
          :disabled="busy || templates.length === 0"
          @open="reloadTemplates"
          @apply="applyTemplate"
          @save-existing="saveExistingTemplate"
          @remove="deleteTemplate"
        >
        </DrawingTemplateMenu>
        <span v-if="templateError && !savingTemplate" role="alert">{{ templateError }}</span>
      </div>
    </template>
  </BaseModal>
  <DrawingTemplateSaveDialog
    :show="savingTemplate && show"
    :busy="busy"
    :error="templateError"
    @close="savingTemplate = false"
    @save="saveTemplate"
  />
</template>

<script setup lang="ts">
  import type {
    DrawingLabelPosition,
    DrawingLabelTarget,
    DrawingObject,
    DrawingStyle,
  } from '@363045841yyt/klinechart-core/controllers'
  import {
    captureDrawingTemplate,
    type DrawingLevel,
    drawingKindParamFields,
    drawingKindStyleFields,
    resolveTemplateLabel,
    resolveTemplateStyle,
    templateStyleFields,
  } from '@363045841yyt/klinechart-core/engine/drawing'
  import ColorPicker from '@vue-src/components/color/impl/ColorPicker.vue'
  import BaseButton from '@vue-src/components/common/button/BaseButton.vue'
  import BaseModal from '@vue-src/components/common/dialog/BaseModal.vue'
  import BaseTextarea from '@vue-src/components/common/form/BaseTextarea.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import { useTabPanel } from '@vue-src/components/common/tabs/useTabPanel.js'
  import {
    type DrawingColorField,
    drawingColorFields,
  } from '@vue-src/components/drawing/settings/config.js'
  import DrawingTemplateSaveDialog from '@vue-src/components/drawing/settings/DrawingTemplateSaveDialog.vue'
  import { useDrawingTemplates } from '@vue-src/composables/chart/useDrawingTemplates.js'
  import { computed, onMounted, ref, watch } from 'vue'
  import IconTablerAlignCenter from '~icons/tabler/align-center'
  import IconTablerAlignLeft from '~icons/tabler/align-left'
  import IconTablerAlignRight from '~icons/tabler/align-right'
  import DrawingTemplateMenu from './DrawingTemplateMenu.vue'
  import { labelTargetName, useDrawingSettingsText } from './settings/useDrawingSettingsText.js'

  const props = defineProps<{
    show: boolean
    drawing: DrawingObject
    editableStyleKeys: ReadonlyArray<keyof DrawingStyle>
  }>()
  const emit = defineEmits<{
    close: []
    updateStyle: [style: Partial<DrawingStyle>]
    updateText: [target: DrawingLabelTarget, text: string, position: DrawingLabelPosition]
    updateParams: [params: Record<string, unknown>]
  }>()
  const activeTab = ref<'style' | 'params' | 'text'>('style')
  const { panelId, panelAttrs } = useTabPanel(() => activeTab.value)
  const visibleStyleFields = computed(() =>
    drawingKindStyleFields(props.drawing.kind)
      .filter((field): field is DrawingColorField => field === 'fill' || field === 'stroke')
      .filter((field) => props.editableStyleKeys.includes(field)),
  )

  /** 可编辑档位的最小形状；参数已在文档写入时校验，这里只做 UI 边界的收窄。 */
  function isDrawingLevel(value: unknown): value is DrawingLevel {
    if (typeof value !== 'object' || value === null) return false
    const level = value as Record<string, unknown>
    return (
      typeof level.ratio === 'number' &&
      typeof level.color === 'string' &&
      typeof level.enabled === 'boolean' &&
      typeof level.label === 'string'
    )
  }
  const paramFields = computed(() => drawingKindParamFields(props.drawing.kind))
  function levelsOf(key: string): DrawingLevel[] {
    const raw = props.drawing.params[key]
    return Array.isArray(raw) ? raw.filter(isDrawingLevel) : []
  }
  function booleanParam(key: string): boolean {
    return props.drawing.params[key] === true
  }
  function numberParam(key: string): number {
    const value = props.drawing.params[key]
    return typeof value === 'number' ? value : 0
  }
  function updateBoolean(key: string, value: boolean): void {
    emit('updateParams', { ...props.drawing.params, [key]: value })
  }
  function updateNumber(key: string, value: number): void {
    emit('updateParams', { ...props.drawing.params, [key]: value })
  }
  function updateLevel(key: string, index: number, patch: Partial<DrawingLevel>): void {
    emit('updateParams', {
      ...props.drawing.params,
      [key]: levelsOf(key).map((level, current) =>
        current === index ? { ...level, ...patch } : level,
      ),
    })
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
  const templateFields = computed(() => templateStyleFields(props.editableStyleKeys))
  const { textTargets, textTarget, textDraft, textPosition, updateText, setTextPosition } =
    useDrawingSettingsText(
      () => props.drawing,
      () => props.show,
      (target, text, position) => emit('updateText', target, text, position),
    )
  function drawingColorValue(field: DrawingColorField): string {
    return props.drawing.style[field] ?? props.drawing.style.stroke
  }
  const tabs = computed(() => [
    { id: 'style' as const, label: '样式' },
    ...(paramFields.value.length > 0 ? [{ id: 'params' as const, label: '参数' }] : []),
    ...(textTarget.value ? [{ id: 'text' as const, label: '文本' }] : []),
  ])
  const alignmentOptions = [
    { position: 'start', label: '靠左', icon: IconTablerAlignLeft },
    { position: 'center', label: '居中', icon: IconTablerAlignCenter },
    { position: 'end', label: '靠右', icon: IconTablerAlignRight },
  ] as const
  const {
    templates,
    names: templateNames,
    busy,
    error: templateError,
    savedName,
    clearError,
    reload: reloadTemplates,
    save: persistTemplate,
    remove: removeStoredTemplate,
  } = useDrawingTemplates(computed(() => props.drawing.kind))
  const savingTemplate = ref(false)

  function openSaveTemplate() {
    clearError()
    savingTemplate.value = true
  }

  function applyTemplate(name: string) {
    const template = templates.value.find((item) => item.name === name)
    if (!template) return
    const style = resolveTemplateStyle(template, templateFields.value)
    const label = resolveTemplateLabel(template, props.drawing)
    if (label) {
      emit('updateText', label.target, label.text, label.position)
    }
    if (Object.keys(style).length) emit('updateStyle', style)
  }

  async function saveTemplate(name: string) {
    if (!name) return
    const template = captureDrawingTemplate(name, props.drawing, templateFields.value)
    if (await persistTemplate(template)) savingTemplate.value = false
  }

  async function saveExistingTemplate(name: string) {
    const template = captureDrawingTemplate(name, props.drawing, templateFields.value)
    await persistTemplate(template, true)
  }

  async function deleteTemplate(name: string) {
    await removeStoredTemplate(name)
  }

  watch(
    () => props.show,
    (show) => {
      if (show) {
        activeTab.value = 'style'
        savingTemplate.value = false
        clearError()
        void reloadTemplates()
      }
    },
  )
  watch(
    () => props.drawing.kind,
    () => {
      activeTab.value = 'style'
      savingTemplate.value = false
      void reloadTemplates()
    },
  )
  onMounted(() => {
    if (props.show) {
      void reloadTemplates()
    }
  })
</script>

<style scoped>
  .drawing-settings-body {
    min-height: 180px;
    /* 与 tab 栏、动作栏之间保留 8px 安全区。 */
    padding-block: var(--klc-space-8, 8px);
  }

  .color-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-block: 8px;
    /* 弹窗正文贴边，行自己消费横向 inset。 */
    padding-inline: var(--base-modal-content-inset);
    font-size: 13px;
    cursor: pointer;
  }

  .level-row {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) 96px auto;
    align-items: center;
    gap: 8px;
    padding-block: 6px;
    padding-inline: var(--base-modal-content-inset);
    font-size: 13px;
  }

  .param-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-block: 8px;
    padding-inline: var(--base-modal-content-inset);
    font-size: 13px;
  }

  .param-row input[type='number'] {
    width: 128px;
    padding: 4px 6px;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 4px;
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text);
    font: inherit;
  }

  .param-row input[type='checkbox'] {
    accent-color: var(--klc-color-ui-accent);
  }

  .param-heading {
    padding: 8px var(--base-modal-content-inset) 2px;
    font-size: 12px;
    color: var(--klc-color-ui-muted);
  }

  .level-list {
    display: flex;
    flex-direction: column;
  }

  .level-row input[type='text'],
  .level-row input:not([type]) {
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 4px;
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text);
    font: inherit;
  }

  .level-row__ratio {
    min-width: 0;
    padding: 4px 6px;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 4px;
    background: var(--klc-color-ui-surface);
    color: var(--klc-color-ui-text);
    font: inherit;
  }

  .level-row__enabled {
    accent-color: var(--klc-color-ui-accent);
  }

  .text-row {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-inline: var(--base-modal-content-inset);
    font-size: 13px;
  }

  .text-row__field {
    background: var(--klc-color-ui-control-background);
  }

  .text-row__select {
    padding: var(--klc-space-8, 8px);
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 6px;
    background: var(--klc-color-ui-control-background);
    color: var(--klc-color-ui-text);
    font: inherit;
  }

  .text-settings {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .text-alignment {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-inline: var(--base-modal-content-inset);
    font-size: 13px;
  }

  .text-alignment__options {
    display: flex;
    border: 1px solid var(--klc-color-ui-border);
    border-radius: 6px;
    overflow: hidden;
  }

  .text-alignment__options button {
    display: grid;
    place-items: center;
    width: 34px;
    height: 30px;
    padding: 0;
    border: 0;
    border-right: 1px solid var(--klc-color-ui-border);
    background: var(--klc-color-ui-control-background);
    color: var(--klc-color-ui-muted);
    cursor: pointer;
  }

  .text-alignment__options button:last-child {
    border-right: 0;
  }

  .text-alignment__options button:hover,
  .text-alignment__options button.is-active {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .text-alignment__options svg {
    width: 16px;
    height: 16px;
  }

  .template-actions {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    width: 100%;
    /* 模板下拉触发器按 Footer 文本动作呈现：度量对齐 BaseButton size="sm"，
       通过 control-button 变量设置，不穿透组件。 */
    --control-button-height: var(--base-button-height, 28px);
    --control-button-inline-padding: var(--klc-space-8, 8px);
    --control-button-color: var(--klc-color-ui-muted);
    --control-button-active-color: var(--klc-color-ui-text);
    --control-button-font-size: var(--klc-text-12-font-size, 12px);
    --control-button-line-height: 1.2;
    --control-button-focus-outline: 2px solid var(--klc-color-ui-focus);
    --control-button-focus-outline-offset: 2px;
  }

</style>
