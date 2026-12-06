<!-- 警报实例的 editorKind 决定图表和侧栏共用的参数弹窗。 -->
<template>
  <PriceAlertDialog
    v-if="editor.rule.editorKind === 'price-alert'"
    :key="editor.rule.id"
    :alerts="editor.alerts"
    :script="editor.script"
    :target="{ mode: 'edit', rule: editor.rule }"
    :sample="sample"
    @close="emit('close')"
  />
  <ParamsDialog
    v-else
    :key="editor.rule.id"
    visible
    :definition-name="editor.script.name"
    :description="editor.script.description"
    :params="editor.script.inputs"
    :values="scriptValues"
    @close="emit('close')"
    @confirm="saveScriptParams"
  >
    <template #after-params>
      <AlertMessageField v-model="messageDraft" :placeholders="placeholders" />
    </template>
  </ParamsDialog>
</template>

<script setup lang="ts">
  import ParamsDialog from '@vue-src/components/params/impl/ParamsDialog.vue'
  import type { ParamValues } from '@vue-src/components/params/types.js'
  import type { AlertEditorTarget } from '@vue-src/composables/alerts/useAlertEditor.js'
  import type { AlertPreviewBar } from '@vue-src/composables/alerts/usePriceAlertForm.js'
  import { alertPlaceholders } from '@vue-src/composables/alerts/placeholders.js'
  import { useToast } from '@vue-src/composables/toast/useToast.js'
  import { computed, ref, watch } from 'vue'
  import AlertMessageField from './AlertMessageField.vue'
  import PriceAlertDialog from './PriceAlertDialog.vue'

  const props = defineProps<{
    editor: AlertEditorTarget
    /** 消息模板预览使用图表末根 K 线。 */
    sample?: AlertPreviewBar
  }>()
  const emit = defineEmits<{ close: [] }>()
  const toast = useToast()
  /** 脚本警报的消息模板；与参数一起提交。 */
  const messageDraft = ref(props.editor.rule.message)
  const placeholders = alertPlaceholders()
  watch(
    () => props.editor.rule.id,
    () => {
      messageDraft.value = props.editor.rule.message
    },
  )
  const scriptValues = computed<ParamValues>(() => {
    const values: ParamValues = {}
    for (const input of props.editor.script.inputs) values[input.path] = input.default
    for (const [key, value] of Object.entries(props.editor.rule.inputs)) {
      if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') values[key] = value
    }
    return values
  })

  /** 保存脚本参数与消息模板并关闭当前实例的编辑器。 */
  function saveScriptParams(values: ParamValues): void {
    const { alerts, rule } = props.editor
    const message = messageDraft.value.trim()
    if (!message) {
      toast.show({ message: '消息不能为空', tone: 'danger' })
      return
    }
    try {
      alerts.update(rule.id, { inputs: values, message })
      emit('close')
    } catch (cause) {
      toast.show({ message: cause instanceof Error ? cause.message : String(cause), tone: 'danger' })
    }
  }
</script>
