<!--
  共享单行输入框：统一 v-model、尺寸与 form-control 外观。
  - 默认在 change（失焦或回车）时提交，表单字段不会把输入中间态写进模型；
  - `live` 用于聊天、搜索、实时校验等受控输入，每次 input 即同步；
  - 原生 input 属性（id、maxlength、autocomplete、disabled、aria-*、事件）全部透传。
-->
<template>
  <input
    ref="field"
    :class="{
      'form-control': variant !== 'inline',
      'form-control--underline': variant === 'underline',
      'form-control-inline-name': variant === 'inline',
    }"
    :type="type"
    :value="model"
    @input="onInput"
    @change="onChange"
  />
</template>

<script setup lang="ts">
  import './form-control.css'

  import { useTemplateRef } from 'vue'

  const props = withDefaults(
    defineProps<{
      /** 外观变体：default 为四边框；underline 只保留下边线；inline 为行内命名控件。 */
      variant?: 'default' | 'underline' | 'inline'
      /** 原生输入类型。 */
      type?: string
      /** 输入即同步；默认 false，失焦或回车（change）才提交。 */
      live?: boolean
    }>(),
    { variant: 'default', type: 'text', live: false },
  )

  // Vue 会把 type=number 的输入转为数值。共享组件的模型始终向调用方提供字符串。
  const model = defineModel<string>({ required: true, set: (value) => String(value) })
  const field = useTemplateRef<HTMLInputElement>('field')

  /** live 模式每次输入都同步；默认模式保持 DOM 草稿，等 change 提交。 */
  function onInput(event: Event): void {
    if (!props.live) return
    model.value = (event.target as HTMLInputElement).value
  }

  /** change（失焦或回车）是表单字段的提交边界。 */
  function onChange(event: Event): void {
    model.value = (event.target as HTMLInputElement).value
  }

  defineExpose({
    /** 聚焦内部输入框。 */
    focus: () => field.value?.focus(),
    /** 全选内部输入框文本。 */
    select: () => field.value?.select(),
    /** 原生 input 元素，供调用方读取选择范围等。 */
    el: field,
    /** 撤销尚未提交的输入，回到模型当前值；数字字段拒绝非法值时使用。 */
    reset: () => {
      if (field.value) field.value.value = model.value
    },
    /** 原生校验状态；空值是否可接受由调用方判断。 */
    isValid: () => field.value?.validity.valid ?? false,
  })
</script>
