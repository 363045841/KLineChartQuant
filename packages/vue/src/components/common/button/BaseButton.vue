<!--
  ReUI 风格按钮原语：统一填充、描边、幽灵、危险与链接档位，以及文本和图标尺寸。
  视觉规则移植自 ReUI / shadcn base-nova Button，颜色全部消费界面 Token；不提供文字下划线动作或外部样式变量。
-->
<template>
  <button
    ref="button"
    :type="type"
    class="base-button"
    :class="[
      `base-button--variant-${variant}`,
      `base-button--size-${size}`,
      `base-button--tone-${tone}`,
      `base-button--shape-${shape}`,
      { 'base-button--block': block, 'base-button--wrap': wrap },
    ]"
    :disabled="disabled"
  >
    <slot />
  </button>
</template>

<script setup lang="ts">
  import { useTemplateRef } from 'vue'

  withDefaults(
    defineProps<{
      /** 原生 button type。 */
      type?: 'button' | 'submit' | 'reset'
      /** ReUI 按钮档位：primary 填充、次级填充、描边、幽灵、危险软填充、链接与危险链接。 */
      variant?:
        | 'default'
        | 'secondary'
        | 'outline'
        | 'ghost'
        | 'destructive'
        | 'link'
        | 'link-danger'
        | 'toggle'
        | 'toggle-outline'
      /** ReUI 尺寸：文本档 chip / xs / sm / default / lg / inline，图标档 icon-compact / icon-xs / icon-sm / icon / icon-lg。 */
      size?:
        | 'default'
        | 'chip'
        | 'xs'
        | 'sm'
        | 'lg'
        | 'inline'
        | 'icon'
        | 'icon-compact'
        | 'icon-xs'
        | 'icon-sm'
        | 'icon-lg'
      /** 语义色：默认跟随 variant；状态反馈只在根节点覆盖前景色。 */
      tone?: 'default' | 'success' | 'danger'
      /** 外形：默认圆角、胶囊、圆形或直角。 */
      shape?: 'default' | 'pill' | 'circle' | 'square'
      /** 是否撑满剩余宽度并左对齐，用于列表行选择。 */
      block?: boolean
      /** 是否允许文本换行并自适应高度，用于多行提示按钮。 */
      wrap?: boolean
      /** 禁用态。 */
      disabled?: boolean
    }>(),
    {
      type: 'button',
      variant: 'default',
      size: 'default',
      tone: 'default',
      shape: 'default',
      block: false,
      wrap: false,
      disabled: false,
    },
  )

  const button = useTemplateRef<HTMLButtonElement>('button')

  defineExpose({
    /** 原生按钮元素，供浮层定位等调用方获取触发元素。 */
    el: button,
    /** 聚焦原生按钮，供行内确认等需要受控焦点的调用方使用。 */
    focus: () => button.value?.focus(),
  })
</script>

<style scoped>
  /*
   * 基础几何与状态规则移植 ReUI base-nova Button：
   * 1px 透明边框 + padding-box 背景、8px 圆角、按压下移 1px、focus 用 3px 环、disabled 50% 不透明度。
   * 私有状态变量仅用于 interaction.css 在 data-hover-feedback="off" 下恢复静止外观。
   */
  .base-button {
    --_base-button-bg: transparent;
    --_base-button-fg: var(--klc-color-ui-text);
    --_base-button-hover-bg: transparent;
    --_base-button-hover-fg: var(--_base-button-fg);
    --_base-button-border-color: transparent;
    --_base-button-shadow: none;
    --_base-button-icon-size: var(--klc-space-16);

    box-sizing: border-box;
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-4);
    min-width: 0;
    height: 28px;
    padding-block: 0;
    padding-inline: var(--klc-space-8);
    border: 1px solid var(--_base-button-border-color);
    border-radius: var(--klc-radius-md);
    background-clip: padding-box;
    background-color: var(--_base-button-bg);
    box-shadow: var(--_base-button-shadow);
    color: var(--_base-button-fg);
    font-family: inherit;
    font-size: var(--klc-text-13-font-size);
    font-weight: var(--klc-font-weight-ui);
    line-height: var(--klc-text-13-line-height);
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    outline: none;
    transition:
      background-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      border-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      box-shadow var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      translate var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .base-button :slotted(svg) {
    pointer-events: none;
    flex-shrink: 0;
    width: var(--_base-button-icon-size);
    height: var(--_base-button-icon-size);
  }

  .base-button:active:not(:disabled):not([aria-haspopup]) {
    translate: 0 1px;
  }

  .base-button:focus-visible {
    border-color: var(--klc-color-ui-focus);
    box-shadow: 0 0 0 var(--klc-space-4) var(--klc-color-ui-focus-ring);
  }

  .base-button[aria-invalid='true'] {
    border-color: var(--klc-color-ui-danger);
    box-shadow: 0 0 0 var(--klc-space-4)
      color-mix(in srgb, var(--klc-color-ui-danger) 20%, transparent);
  }

  .base-button[aria-invalid='true']:focus-visible {
    border-color: var(--klc-color-ui-danger-border);
  }

  .base-button:disabled {
    pointer-events: none;
    opacity: 0.5;
    cursor: default;
  }

  /* 主操作：反相强调填充，hover 降至 80% 不透明度。 */
  .base-button--variant-default {
    --_base-button-bg: var(--klc-color-ui-active);
    --_base-button-fg: var(--klc-color-ui-on-active);
    --_base-button-hover-bg: color-mix(in srgb, var(--klc-color-ui-active) 80%, transparent);
    --_base-button-hover-fg: var(--klc-color-ui-on-active);
  }

  /* 次级操作：控件底色填充，hover 向正文色混入 5%。 */
  .base-button--variant-secondary {
    --_base-button-bg: var(--klc-color-ui-control-background);
    --_base-button-fg: var(--klc-color-ui-text);
    --_base-button-hover-bg: color-mix(
      in srgb,
      var(--klc-color-ui-control-background),
      var(--klc-color-ui-text) 5%
    );
    --_base-button-hover-fg: var(--klc-color-ui-text);
  }

  /* 描边操作：背景色 + 描边 + 1 级抬升阴影。 */
  .base-button--variant-outline {
    --_base-button-bg: var(--klc-color-ui-background);
    --_base-button-fg: var(--klc-color-ui-text);
    --_base-button-hover-bg: var(--klc-color-ui-hover);
    --_base-button-hover-fg: var(--klc-color-ui-text);
    --_base-button-border-color: var(--klc-color-ui-border);
    --_base-button-shadow: var(--klc-elevation-1);
  }

  /* 幽灵操作：无底色，hover 出界面 hover 底色。 */
  .base-button--variant-ghost {
    --_base-button-bg: transparent;
    --_base-button-fg: var(--klc-color-ui-text);
    --_base-button-hover-bg: var(--klc-color-ui-hover);
    --_base-button-hover-fg: var(--klc-color-ui-text);
  }

  /* 危险操作：软危险色填充，hover 加深至 20%。 */
  .base-button--variant-destructive {
    --_base-button-bg: color-mix(in srgb, var(--klc-color-ui-danger) 10%, transparent);
    --_base-button-fg: var(--klc-color-ui-danger);
    --_base-button-hover-bg: color-mix(in srgb, var(--klc-color-ui-danger) 20%, transparent);
    --_base-button-hover-fg: var(--klc-color-ui-danger);
  }

  .base-button--variant-destructive:focus-visible {
    border-color: var(--klc-color-ui-danger-border);
    box-shadow: 0 0 0 var(--klc-space-4)
      color-mix(in srgb, var(--klc-color-ui-danger) 20%, transparent);
  }

  /* 链接操作：主操作色文字，hover 出现下划线，无填充无边框。 */
  .base-button--variant-link {
    --_base-button-bg: transparent;
    --_base-button-fg: var(--klc-color-ui-active);
    --_base-button-hover-bg: transparent;
    --_base-button-hover-fg: var(--klc-color-ui-active);
    text-underline-offset: var(--klc-space-4);
  }

  /* 危险链接操作：保留文字下划线形式，只把文字色切为危险色。 */
  .base-button--variant-link-danger {
    --_base-button-bg: transparent;
    --_base-button-fg: var(--klc-color-ui-danger-text);
    --_base-button-hover-bg: transparent;
    --_base-button-hover-fg: var(--klc-color-ui-danger-text);
    text-underline-offset: var(--klc-space-4);
  }

  .base-button--variant-link-danger:focus-visible {
    border-color: var(--klc-color-ui-danger-border);
    box-shadow: 0 0 0 var(--klc-space-4)
      color-mix(in srgb, var(--klc-color-ui-danger) 20%, transparent);
  }

  /* 切换档：无边框、弱化字色，aria-pressed 表达选中态。 */
  .base-button--variant-toggle {
    --_base-button-bg: transparent;
    --_base-button-fg: var(--klc-color-ui-muted);
    --_base-button-hover-bg: var(--klc-color-ui-hover);
    --_base-button-hover-fg: var(--klc-color-ui-text);
    --_base-button-border-color: transparent;
  }

  .base-button--variant-toggle-outline {
    --_base-button-bg: transparent;
    --_base-button-fg: var(--klc-color-ui-text);
    --_base-button-hover-bg: var(--klc-color-ui-hover);
    --_base-button-hover-fg: var(--klc-color-ui-text);
    --_base-button-border-color: var(--klc-color-ui-border);
  }

  .base-button--variant-toggle[aria-pressed='true'],
  .base-button--variant-toggle-outline[aria-pressed='true'] {
    --_base-button-bg: var(--klc-color-ui-selected);
    --_base-button-fg: var(--klc-color-ui-text);
    --_base-button-hover-bg: var(--klc-color-ui-selected);
    --_base-button-hover-fg: var(--klc-color-ui-text);
  }

  .base-button--tone-success {
    --_base-button-fg: var(--klc-color-ui-success);
    --_base-button-hover-fg: var(--klc-color-ui-success);
  }

  .base-button--tone-danger {
    --_base-button-fg: var(--klc-color-ui-danger-text);
    --_base-button-hover-fg: var(--klc-color-ui-danger-text);
  }

  .base-button--shape-pill,
  .base-button--shape-circle {
    border-radius: var(--klc-radius-full);
  }

  .base-button--shape-square {
    border-radius: 0;
  }

  .base-button--block {
    flex: 1 1 auto;
    width: 100%;
    justify-content: flex-start;
    text-align: left;
  }

  /* 展开态沿用 hover 底色，避免展开后颜色回弹。 */
  .base-button--variant-secondary[aria-expanded='true'],
  .base-button--variant-outline[aria-expanded='true'],
  .base-button--variant-ghost[aria-expanded='true'],
  .base-button--variant-toggle[aria-expanded='true'],
  .base-button--variant-toggle-outline[aria-expanded='true'] {
    background-color: var(--_base-button-hover-bg);
    color: var(--_base-button-hover-fg);
  }

  @media (hover: hover) and (pointer: fine) {
    .base-button:hover:not(:disabled) {
      background-color: var(--_base-button-hover-bg);
      color: var(--_base-button-hover-fg);
    }

    .base-button--variant-destructive:hover:not(:disabled) {
      border-color: transparent;
    }

    .base-button--variant-link:hover:not(:disabled),
    .base-button--variant-link-danger:hover:not(:disabled) {
      text-decoration-line: underline;
    }
  }

  .base-button--variant-link:focus-visible,
  .base-button--variant-link-danger:focus-visible {
    text-decoration-line: underline;
  }

  /* 文本档尺寸：针对本项目紧凑界面缩放，chip=22px/11px/600（工具栏切换胶囊），xs=24px/12px，sm=28px/13px，default=32px/13px，lg=36px/14px。 */
  .base-button--size-chip {
    height: 22px;
    gap: var(--klc-space-4);
    padding-inline: var(--klc-space-8);
    border-radius: var(--klc-radius-xs);
    font-size: var(--klc-text-11-font-size);
    font-weight: var(--klc-font-weight-brand);
    line-height: var(--klc-text-11-line-height);
    --_base-button-icon-size: var(--klc-space-12);
  }

  .base-button--size-xs {
    height: var(--klc-space-24);
    gap: var(--klc-space-4);
    padding-inline: var(--klc-space-8);
    font-size: var(--klc-text-12-font-size);
    line-height: var(--klc-text-12-line-height);
    --_base-button-icon-size: var(--klc-space-12);
  }

  .base-button--size-sm {
    height: 28px;
    gap: var(--klc-space-4);
    padding-inline: var(--klc-space-8);
    font-size: var(--klc-text-13-font-size);
    line-height: var(--klc-text-13-line-height);
  }

  .base-button--size-default {
    height: var(--klc-space-32);
    gap: calc(var(--klc-space-4) + var(--klc-space-2));
    padding-inline: calc(var(--klc-space-8) + var(--klc-space-2));
    font-size: var(--klc-text-13-font-size);
    line-height: var(--klc-text-13-line-height);
  }

  .base-button--size-lg {
    height: calc(var(--klc-space-32) + var(--klc-space-4));
    gap: calc(var(--klc-space-4) + var(--klc-space-2));
    padding-inline: calc(var(--klc-space-8) + var(--klc-space-4));
    font-size: var(--klc-text-14-font-size);
    line-height: var(--klc-text-14-line-height);
  }

  /* 行内文字链接：尺寸与字体跟随所在正文，用于句子中嵌入的动作。 */
  .base-button--size-inline {
    height: auto;
    gap: var(--klc-space-4);
    padding: 0;
    font: inherit;
    vertical-align: baseline;
    --_base-button-icon-size: 1em;
  }

  /* 链接档始终按文字动作处理，不保留按钮横向留白。 */
  .base-button--variant-link,
  .base-button--variant-link-danger {
    padding-inline: 0;
  }

  /* 图标档尺寸：icon-compact=24px/16px，icon-xs=24px/12px，icon-sm=32px/16px，icon=36px/16px，icon-lg=40px/16px。 */
  .base-button--size-icon-compact,
  .base-button--size-icon-xs,
  .base-button--size-icon-sm,
  .base-button--size-icon,
  .base-button--size-icon-lg {
    padding-inline: 0;
    gap: 0;
  }

  .base-button--size-icon-compact {
    width: var(--klc-space-24);
    height: var(--klc-space-24);
  }

  .base-button--size-icon-xs {
    width: var(--klc-space-24);
    height: var(--klc-space-24);
    --_base-button-icon-size: var(--klc-space-12);
  }

  .base-button--size-icon-sm {
    width: var(--klc-space-32);
    height: var(--klc-space-32);
  }

  .base-button--size-icon {
    width: calc(var(--klc-space-32) + var(--klc-space-4));
    height: calc(var(--klc-space-32) + var(--klc-space-4));
  }

  .base-button--size-icon-lg {
    width: var(--klc-space-40);
    height: var(--klc-space-40);
  }

  /* 多行文本按钮覆盖固定高度，保留共享字号与圆角。 */
  .base-button--wrap {
    height: auto;
    padding-block: var(--klc-space-4);
    white-space: normal;
    text-align: center;
  }
</style>
