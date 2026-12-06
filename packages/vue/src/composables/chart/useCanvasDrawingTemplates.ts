// 画布浮条的模板门面：在共享模板 CRUD 之上，用同一份设置 schema 应用与抓取。
import type { SettingsPatch } from '@363045841yyt/klinechart-core'
import type { DrawingObject } from '@363045841yyt/klinechart-core/controllers'
import type { DrawingTemplateStore } from '@363045841yyt/klinechart-core/engine/drawing'
import {
  captureDrawingTemplate,
  drawingSettingsSchemaFor,
  templateSettingsFor,
} from '@363045841yyt/klinechart-core/engine/drawing'
import { computed, type Ref, ref, watch } from 'vue'
import { useDrawingTemplates } from './useDrawingTemplates.js'

/**
 * 画布浮条的模板 CRUD 与设置写入。
 *
 * @param selectedDrawings 当前选区；模板只针对首个 kind
 * @param applySettings 设置写入；一次应用只产生一个 patch
 * @param store 模板仓库，默认 IndexedDB 实现，测试可注入替身
 */
export function useCanvasDrawingTemplates(
  selectedDrawings: Readonly<Ref<ReadonlyArray<DrawingObject>>>,
  applySettings: (patch: SettingsPatch) => void,
  store?: DrawingTemplateStore,
) {
  const scopeKind = computed(() => selectedDrawings.value[0]?.kind)
  const {
    templates,
    names,
    busy,
    error,
    savedName,
    clearError,
    reload,
    save: persist,
    remove: deleteTemplate,
  } = useDrawingTemplates(scopeKind, store)
  const showSave = ref(false)

  /** 当前选区共有的设置声明；模板只应用其中仍可持久化的字段。 */
  const schema = computed(() => drawingSettingsSchemaFor(selectedDrawings.value))
  const canUse = computed(() => schema.value.fields.some((field) => field.persistable !== false))

  function openSave() {
    if (selectedDrawings.value.length !== 1) return
    clearError()
    showSave.value = true
  }

  /** 应用模板：模板本身就是设置快照，直接作为一次 patch 提交。 */
  function apply(name: string) {
    const template = templates.value.find((item) => item.name === name)
    if (!template || selectedDrawings.value.length === 0) return
    const patch = templateSettingsFor(template, schema.value)
    if (Object.keys(patch).length > 0) applySettings(patch)
  }

  async function save(name: string) {
    const drawing = selectedDrawings.value[0]
    if (selectedDrawings.value.length !== 1 || !drawing) return
    const template = captureDrawingTemplate(name, drawing)
    if (await persist(template)) showSave.value = false
  }

  async function saveExisting(name: string) {
    const drawing = selectedDrawings.value[0]
    if (selectedDrawings.value.length !== 1 || !drawing) return
    const template = captureDrawingTemplate(name, drawing)
    await persist(template, true)
  }

  // 保存针对单个图元，选区变化后按钮语义失效，直接收起保存弹窗。
  watch(
    () => selectedDrawings.value.map((drawing) => drawing.id).join('\0'),
    () => {
      if (!busy.value) showSave.value = false
    },
  )

  return {
    names,
    canUse,
    showSave,
    busy,
    error,
    savedName,
    reload,
    apply,
    openSave,
    save,
    saveExisting,
    remove: deleteTemplate,
  }
}
