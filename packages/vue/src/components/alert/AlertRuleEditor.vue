<!-- 警报实例的 editorKind 决定图表和侧栏共用的参数弹窗。 -->
<template>
  <PriceAlertDialog
    v-if="editor.rule.editorKind === 'price-alert'"
    :key="editor.rule.id"
    :alerts="editor.alerts"
    :script="editor.script"
    :target="{ mode: 'edit', rule: editor.rule }"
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
  />
</template>

<script setup lang="ts">
  import ParamsDialog from '@vue-src/components/params/impl/ParamsDialog.vue'
  import type { ParamValues } from '@vue-src/components/params/types.js'
  import type { AlertEditorTarget } from '@vue-src/composables/alerts/useAlertEditor.js'
  import { useToast } from '@vue-src/composables/toast/useToast.js'
  import { computed } from 'vue'
  import PriceAlertDialog from './PriceAlertDialog.vue'

  const props = defineProps<{ editor: AlertEditorTarget }>()
  const emit = defineEmits<{ close: [] }>()
  const toast = useToast()
  const scriptValues = computed<ParamValues>(() => {
    const values: ParamValues = {}
    for (const input of props.editor.script.inputs) values[input.key] = input.default
    for (const [key, value] of Object.entries(props.editor.rule.inputs)) {
      if (typeof value === 'number' || typeof value === 'string' || typeof value === 'boolean') values[key] = value
    }
    return values
  })

  /** 保存脚本参数并关闭当前实例的编辑器。 */
  function saveScriptParams(values: ParamValues): void {
    const { alerts, rule } = props.editor
    try {
      alerts.update(rule.id, { inputs: values })
      emit('close')
    } catch (cause) {
      toast.show({ message: cause instanceof Error ? cause.message : String(cause), tone: 'danger' })
    }
  }
</script>
