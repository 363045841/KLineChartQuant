<!--
  共享多行输入：按内容自增高，没有原生拖拽手柄。
  - 支持 `field-sizing: content`（Baseline 2026）时完全由 CSS 处理；
  - 不支持时用 JS 兜底：输入后按 scrollHeight 设置高度；
  - 最小/最大高度用行数表示（基于 1lh），超过最大高度后内部滚动；
  - 默认在 change（失焦）时提交，`live` 用于聊天等受控输入；
  - 其余属性（placeholder、spellcheck、aria-*、事件）透传到 <textarea>。
-->
<template>
  <textarea
    ref="field"
    class="base-textarea"
    :class="[
      `base-textarea--${size}`,
      `base-textarea--${variant}`,
      { 'base-textarea--js-autosize': !nativeSizing },
    ]"
    :rows="minRows"
    :style="sizeVars"
    :value="model"
    @input="onInput"
    @change="onChange"
  />
</template>

<script setup lang="ts">
  import { supportsFieldSizing } from '@vue-src/composables/overlay/platform.js'
  import { computed, nextTick, onMounted, useTemplateRef, watch } from 'vue'

  const props = withDefaults(
    defineProps<{
      /** 最少显示行数。 */
      minRows?: number
      /** 最多显示行数；超过后内部滚动。 */
      maxRows?: number
      /** 外观变体：default 为四周描边，underline 只保留下边线，plain 无框嵌入宿主表面。 */
      variant?: 'default' | 'underline' | 'plain'
      size?: 'sm' | 'md'
      /** 输入即同步；默认 false，失焦才提交。 */
      live?: boolean
    }>(),
    { minRows: 3, maxRows: 8, variant: 'default', size: 'md', live: false },
  )

  const model = defineModel<string>({ required: true })

  const field = useTemplateRef<HTMLTextAreaElement>('field')
  const nativeSizing = supportsFieldSizing()

  const sizeVars = computed(() => ({
    '--base-textarea-min-rows': String(props.minRows),
    '--base-textarea-max-rows': String(props.maxRows),
  }))

  /** JS 兜底：高度跟随内容，并受 CSS 的 min/max-block-size 约束。 */
  function resize(): void {
    const element = field.value
    if (nativeSizing || !element) return
    element.style.height = 'auto'
    element.style.height = `${element.scrollHeight}px`
  }

  /** 输入时始终自增高；只有 live 模式同步模型，其余等 change 提交。 */
  function onInput(): void {
    resize()
    if (props.live) model.value = field.value?.value ?? ''
  }

  /** change（失焦）是表单字段的提交边界。 */
  function onChange(): void {
    model.value = field.value?.value ?? ''
  }

  watch(model, () => void nextTick(resize))
  watch(
    () => [props.minRows, props.maxRows],
    () => void nextTick(resize),
  )
  onMounted(resize)

  defineExpose({
    focus: () => field.value?.focus(),
    select: () => field.value?.select(),
    el: field,
    /** 在光标处插入文本，替换选区并把光标移到插入内容之后。 */
    insertAtCursor: (text: string) => {
      const element = field.value
      if (!element) return
      // 以 DOM 当前文本为基准，未提交的输入也要保留。
      const current = element.value
      const start = element.selectionStart ?? current.length
      const end = element.selectionEnd ?? start
      model.value = `${current.slice(0, start)}${text}${current.slice(end)}`
      void nextTick(() => {
        element.focus()
        const caret = start + text.length
        element.setSelectionRange(caret, caret)
      })
    },
  })
</script>

<style scoped>
  /* 默认外观保持无层：宿主 reset 必须是零特异性 :where()，组件类才能压过它；不要改回 @layer。 */
  .base-textarea {
    --_base-textarea-padding-block: var(--klc-space-8, 8px);
    --_base-textarea-padding-inline: var(--klc-space-12, 12px);
    --_base-textarea-border: 1px;

    display: block;
    box-sizing: border-box;
    width: 100%;
    field-sizing: content;
    resize: none;
    min-block-size: calc(
      var(--base-textarea-min-rows) * 1lh + 2 * var(--base-textarea-padding-block, var(--_base-textarea-padding-block)) + 2 *
        var(--base-textarea-border, var(--_base-textarea-border))
    );
    max-block-size: calc(
      var(--base-textarea-max-rows) * 1lh + 2 * var(--base-textarea-padding-block, var(--_base-textarea-padding-block)) + 2 *
        var(--base-textarea-border, var(--_base-textarea-border))
    );
    overflow-y: auto;
    padding: var(
        --base-textarea-padding-block,
        var(--_base-textarea-padding-block)
      )
      var(--base-textarea-padding-inline, var(--_base-textarea-padding-inline));
    border: var(--base-textarea-border, var(--_base-textarea-border)) solid var(--klc-color-ui-border);
    border-radius: var(--klc-radius-sm, 6px);
    background: var(--klc-color-ui-input, transparent);
    color: var(--klc-color-ui-text);
    font: inherit;
    font-size: var(
      --base-textarea-font-size,
      var(--klc-text-copy-13-font-size, 13px)
    );
    line-height: var(
      --base-textarea-line-height,
      var(--klc-text-copy-13-line-height, 18px)
    );
    /* 聚焦不画边框或焦点环，光标即提示。 */
    outline: none;
  }

  .base-textarea--sm {
    --_base-textarea-padding-block: var(--klc-space-4, 4px);

    padding-inline: var(--klc-space-8, 8px);
    font-size: var(--klc-text-12-font-size, 12px);
    line-height: var(--klc-text-12-line-height, 16px);
  }

  /* 无框嵌入变体：由宿主提供内边距与排版变量，组件不猜测外层表面。 */
  .base-textarea--plain {
    --_base-textarea-border: 0;

    border: 0;
    border-radius: var(--base-textarea-radius, var(--klc-radius-md, 8px));
    background: transparent;
    color: var(--klc-color-ui-text);
  }

  /* 下划线变体：嵌在设置卡片/连接表单里，只提亮底线，不画四周框。 */
  .base-textarea--underline {
    --_base-textarea-border: 0;

    padding-inline: var(--klc-space-2, 2px);
    border-bottom: 1px solid var(--klc-color-ui-border);
    border-radius: 0;
    background: transparent;
    transition: border-color var(--klc-motion-dur-fast) var(--klc-motion-ease-out);
  }

  .base-textarea--underline:focus {
    border-bottom-color: var(--klc-color-ui-border-strong);
  }

  .base-textarea:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
</style>
