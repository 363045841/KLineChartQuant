<!--
  日期时间输入：只在 change 时提交，避免分段输入的中间年份（0002 等）进入状态。
  外观复用 form-control，min、step、aria-* 等原生属性由父级透传。
-->
<template>
  <input
    ref="field"
    v-bind="$attrs"
    class="form-control"
    type="datetime-local"
    :value="modelValue"
    @change="commit"
  />
</template>

<script setup lang="ts">
  import './form-control.css'
  import { useTemplateRef } from 'vue'

  defineOptions({ inheritAttrs: false })
  defineProps<{ modelValue: string }>()
  const emit = defineEmits<{ 'update:modelValue': [value: string] }>()
  const field = useTemplateRef<HTMLInputElement>('field')

  /** 浏览器完成整段输入后才给出可提交的值。 */
  function commit(event: Event): void {
    emit('update:modelValue', (event.target as HTMLInputElement).value)
  }

  defineExpose({
    focus: () => field.value?.focus(),
    el: field,
  })
</script>
