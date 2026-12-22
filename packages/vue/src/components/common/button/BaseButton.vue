<!-- 共享按钮：默认是文字动作（悬停出下划线），variant 切换文字动作的颜色；chip 是工具栏的紧凑切换胶囊。 -->
<template>
  <button
    ref="button"
    class="base-button"
    :class="[`base-button--${size}`, `base-button--${variant}`]"
    :type="type"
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
      /** 按钮尺寸：md 用于 Modal footer，sm 用于工具栏等紧凑场景，inline 用于句子内的文字动作。 */
      size?: 'md' | 'sm' | 'inline'
      /** 操作层级：default 弱化文字、primary 始终正文色、link 链接蓝；chip 是工具栏切换胶囊，无下划线。 */
      variant?: 'default' | 'primary' | 'link' | 'chip'
      /** 禁用态。 */
      disabled?: boolean
    }>(),
    {
      type: 'button',
      size: 'md',
      variant: 'default',
      disabled: false,
    },
  )

  const button = useTemplateRef<HTMLButtonElement>('button')

  defineExpose({
    /** 聚焦原生按钮，供行内确认等需要受控焦点的调用方使用。 */
    focus: () => button.value?.focus(),
  })
</script>

<style scoped>
  /*
   * 公开的 --base-button-* 只作为外部覆盖输入，原语自身只声明私有的 --_base-button-* 默认值：
   * 两个命名空间互不竞争，业务覆盖不依赖选择器特异性或样式表加载顺序，也不需要 :where() 降特异性。
   * 默认外观保持无层：宿主 reset 必须是零特异性 :where()，组件类才能压过它；不要改回 @layer。
   */
  .base-button {
    /* 行内留白同时决定 Footer 下划线的宽度，两者共用同一个值。 */
    --_base-button-inline-padding: var(--klc-space-8, 8px);
    /* 下划线与按钮下缘的距离；小尺寸按钮单独收窄，避免线贴到文字底边。 */
    --_base-button-underline-offset: 5px;
    /* 默认外观就是文字动作：悬停/聚焦时下划线由中间展开，不出底色。 */
    --_base-button-underline: '';
    --_base-button-background: transparent;
    --_base-button-hover-background: transparent;
    --_base-button-color: var(--klc-color-ui-muted);
    --_base-button-hover-color: var(--klc-color-ui-text);
    position: relative;
    box-sizing: border-box;
    display: inline-flex;
    flex: var(--base-button-flex, 0 0 auto);
    align-items: center;
    justify-content: var(--base-button-justify, center);
    gap: var(--base-button-gap, var(--klc-space-4, 4px));
    min-width: 0;
    height: var(--base-button-height, 28px);
    padding: var(--base-button-padding-block, 0)
      var(--base-button-inline-padding, var(--_base-button-inline-padding));
    border: 1px var(--base-button-border-style, solid)
      var(--base-button-border-color, transparent);
    border-radius: var(--base-button-radius, var(--klc-radius-xs, 4px));
    font-size: var(--base-button-font-size, var(--klc-text-label-13-font-size, 13px));
    line-height: var(--base-button-line-height, 1.2);
    white-space: nowrap;
    cursor: pointer;
    color: var(--base-button-color, var(--_base-button-color));
    background: var(--base-button-background, var(--_base-button-background));
    transition:
      background var(--klc-motion-dur-fast) var(--klc-motion-ease-standard),
      color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .base-button--sm {
    --_base-button-underline-offset: 3px;
    height: var(--base-button-height, 24px);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  /* 句子内的文字动作：不吃固定高度，字号、字重、行高全部继承所在文字。 */
  .base-button--inline {
    --_base-button-inline-padding: 0px;
    --_base-button-underline-offset: 0px;
    height: auto;
    /* 去掉透明边框，行内元素才不会把所在行撑高。 */
    border: 0;
    font: inherit;
  }

  .base-button--primary {
    --_base-button-color: var(--klc-color-ui-text);
  }

  /*
    链接档：句子内的动作。蓝色文字、无内边距，下划线复用与默认档相同的展开动画，
    hover 不变色也不加底色；只在真正像链接的位置使用（例如失败提示、表单内联操作）。
  */
  .base-button--link {
    /* 0px 而不是 0：无单位零会让 calc(100% - 2 * 0) 在计算值阶段非法。 */
    --_base-button-inline-padding: 0px;
    --_base-button-color: var(--klc-brand-accent-text);
    --_base-button-hover-color: var(--klc-brand-accent-text);
    gap: 0;
  }

  /*
    工具栏切换胶囊：没有文字下划线，hover 出底色；选中态由 aria-pressed 表达。
    公开覆盖变量和内部默认值分开命名，业务组件在同一元素上的覆盖始终生效。
  */
  .base-button--chip {
    --_base-button-underline: none;
    --_base-button-hover-background: var(--klc-color-ui-hover);
    --_base-button-inline-padding: var(--klc-space-8, 8px);
    height: var(--base-button-height, 22px);
    border: 0;
    border-radius: var(--klc-radius-xs, 4px);
    font-size: var(--klc-text-11-font-size, 11px);
    font-weight: 600;
  }

  /* 开启档只靠底色与文字色区分；hover 底色指回开启色，避免悬停把开启态抹掉。 */
  .base-button--chip[aria-pressed='true'] {
    --_base-button-background: var(--klc-color-ui-selected);
    --_base-button-hover-background: var(--klc-color-ui-selected);
    --_base-button-color: var(--klc-color-ui-text);
  }

  /*
    文字动作下划线：默认生成；工具栏胶囊用 chip 变体关闭它。
    宽度用 width 展开而不是 scaleX：合成层回收时缩放会突然变细；
    宽度由控件自己的行内留白变量推导，换尺寸或响应式留白都不会和文字错位。
    与 control-button.css 的同名动画互为镜像，改一处必须同步另一处。
  */
  .base-button::after {
    content: var(--base-button-underline, var(--_base-button-underline));
    position: absolute;
    left: 50%;
    bottom: var(--base-button-underline-offset, var(--_base-button-underline-offset));
    width: 0;
    height: 1px;
    background: currentColor;
    translate: -50% 0;
    transition: width var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .base-button:not(:disabled):hover::after,
  .base-button:not(:disabled):focus-visible::after {
    width: calc(
      100% - 2 * var(--base-button-inline-padding, var(--_base-button-inline-padding))
    );
  }

  @media (hover: hover) and (pointer: fine) {
    .base-button:hover:not(:disabled) {
      background: var(
        --base-button-hover-background,
        var(--_base-button-hover-background)
      );
      color: var(--base-button-hover-color, var(--_base-button-hover-color));
    }
  }

  .base-button:focus-visible {
    outline: 2px solid var(--klc-color-ui-focus);
    outline-offset: 2px;
  }

  .base-button:disabled {
    opacity: 0.45;
    cursor: default;
  }
</style>
