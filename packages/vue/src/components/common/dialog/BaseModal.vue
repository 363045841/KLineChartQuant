<!--
  模态对话框原语：原生 <dialog>.showModal()。
  - 浏览器负责 top layer、背景 inert 与 Esc（cancel 事件）；
  - Tab 在对话框内循环（不逃逸到浏览器 UI），关闭后焦点回到打开前的元素；
  - aria-labelledby 指向标题；关闭按钮有 type 与可访问名称；
  - 进出场用 @starting-style + transition-behavior: allow-discrete，不用定时器；
  - 只接受父组件控制的 open，通过 update:open 请求变更，不持有内部开关状态；
  - --base-modal-content-inset 是弹窗内容横向内边距的唯一来源：Tab 文字、搜索框、
    需要安全区的正文（bodyPadded）与列表行都跟着它，消费方不再各自写横向 padding；
  - 尺寸走 size 预设，宽度/高度/遮罩间距只在特殊弹窗用 props 覆盖。
-->
<template>
  <Teleport :to="teleportTarget">
    <dialog
      v-if="rendered"
      ref="dialog"
      v-bind="$attrs"
      class="base-modal klc-overlay"
      :class="{
        'base-modal--draggable': draggable,
        'base-modal--dragging': dragging,
        'base-modal--resizing': resizing,
        'base-modal--fullscreen': presentation === 'fullscreen',
        'base-modal--sheet': presentation === 'sheet',
      }"
      :style="[modalStyle, dragStyle]"
      :aria-labelledby="labelledBy"
      :aria-label="labelledBy ? undefined : ariaLabel || undefined"
      @cancel.prevent="requestClose"
      @pointerdown="pointerDownOnBackdrop = $event.target === $event.currentTarget"
      @click.self="onBackdropClick"
      @close="onNativeClose"
      @keydown.tab="trapTab"
    >
      <div
        ref="focusContainer"
        class="base-modal__surface"
        :tabindex="initialFocus === 'container' ? -1 : undefined"
        :autofocus="initialFocus === 'container' ? true : undefined"
      >
        <div
          v-if="slots.header || slots.title || title"
          ref="dragHeader"
          class="base-header"
          @pointerdown="startDrag"
          @pointermove="drag"
          @pointerup="stopDrag"
          @pointercancel="stopDrag"
          @lostpointercapture="stopDrag"
        >
          <div v-if="$slots['header-start']" class="base-header-start">
            <slot name="header-start" />
          </div>
          <div class="base-header-left">
            <slot name="header">
              <h2 :id="titleId" class="base-title"><slot name="title">{{ title }}</slot></h2>
            </slot>
          </div>
          <div v-if="dismiss !== 'locked' || slots['header-extra']" class="base-header-right">
            <slot name="header-extra" />
            <BaseIconButton
              v-if="dismiss !== 'locked'"
              class="base-close-btn"
              :label="closeLabel"
              @click="requestClose"
            >
              <IconX aria-hidden="true" />
            </BaseIconButton>
          </div>
        </div>

        <div v-if="slots.subheader" class="base-subheader">
          <slot name="subheader" />
        </div>

        <div v-if="slots.tabs" class="base-modal__tabs">
          <slot name="tabs" />
        </div>

        <div
          class="base-body"
          :class="`base-body--${body}`"
        >
          <slot />
        </div>

        <ModalActions v-if="slots['footer-start'] || slots['footer-end']" class="base-footer">
          <template v-if="slots['footer-start']" #start>
            <slot name="footer-start" />
          </template>
          <template v-if="slots['footer-end']" #end>
            <slot name="footer-end" />
          </template>
        </ModalActions>
      </div>

      <!-- 模态期间 dialog 外的内容是 inert：Undo 等 toast 在对话框内渲染才可交互。 -->
      <ToastViewport v-if="open" placement="bottom-center" />
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import ToastViewport from '@vue-src/components/common/feedback/ToastViewport.vue'
  import { getTabbables } from '@vue-src/composables/overlay/platform.js'
  import {
    provideFullscreenTeleportTarget,
    useFullscreenTeleportTarget,
  } from '@vue-src/composables/ui/useFullscreenTeleportTarget.js'
  import { useModalDrag } from '@vue-src/composables/ui/useModalDrag.js'
  import { useModalResize } from '@vue-src/composables/ui/useModalResize.js'
  import { IconX } from '@vue-src/icons/index.js'
  import {
    computed,
    nextTick,
    onBeforeUnmount,
    onMounted,
    ref,
    useId,
    useSlots,
    useTemplateRef,
    watch,
  } from 'vue'
  import ModalActions from './ModalActions.vue'

  defineOptions({ inheritAttrs: false })

  const props = withDefaults(
    defineProps<{
      /** 唯一开关状态，由父组件持有。 */
      open: boolean
      /** 默认允许拖动标题栏；控件与 data-modal-no-drag 区域不会触发拖动。 */
      draggable?: boolean
      title?: string
      /** 尺寸预设；显式 width 优先。 */
      size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl'
      /** 显式宽度：fit-content 或超宽弹窗使用，默认 min(92vw, 400px)。 */
      width?: string
      /** 内容自适应宽度时的下限，仍受视口可用宽度约束。 */
      minWidth?: string
      /** 表单正文自带内边距，列表正文把滚动交给内容区。 */
      body?: 'scroll' | 'form' | 'list' | 'fixed-form'
      /** locked 禁止用户触发关闭，explicit 保留关闭按钮与 Escape。 */
      dismiss?: 'auto' | 'explicit' | 'locked'
      /** dialog 为居中浮层，fullscreen 为铺满视口的无圆角表面，sheet 为贴底展开的分组面板。 */
      presentation?: 'dialog' | 'fullscreen' | 'sheet'
      /** 无标题时的可访问名称。 */
      ariaLabel?: string
      /** 关闭按钮的可访问名称。 */
      closeLabel?: string
      /**
       * 打开时的初始焦点策略。
       * auto 沿用浏览器原生 dialog 的默认聚焦；container 显式聚焦弹窗表面容器，
       * 避免原生聚焦把搜索框或输入控件作为初始目标（移动端会弹出虚拟键盘）。
       */
      initialFocus?: 'auto' | 'container'
    }>(),
    {
      title: '',
      draggable: true,
      width: '',
      minWidth: '',
      body: 'scroll',
      dismiss: 'auto',
      presentation: 'dialog',
      ariaLabel: '',
      closeLabel: '关闭',
      initialFocus: 'auto',
    },
  )

  const emit = defineEmits<{
    'update:open': [value: boolean]
  }>()

  const slots = useSlots()
  const titleId = `base-modal-title-${useId()}`
  const labelledBy = computed(() =>
    !slots.header && (slots.title || props.title) ? titleId : undefined,
  )

  const teleportTarget = useFullscreenTeleportTarget()
  const dialog = useTemplateRef<HTMLDialogElement>('dialog')
  const focusContainer = useTemplateRef<HTMLElement>('focusContainer')
  const { resizing } = useModalResize(dialog)
  const dragHeader = useTemplateRef<HTMLElement>('dragHeader')
  const { dragging, dragStyle, startDrag, drag, stopDrag } = useModalDrag(
    dialog,
    dragHeader,
    () => props.draggable,
    () => props.open,
  )
  // 原生 modal dialog 位于 top layer，dialog 外的内容是 inert；内部弹层也挂在 dialog 内。
  provideFullscreenTeleportTarget(dialog)

  // 仅控制退场期间 DOM 的存续，不参与判断弹窗是否打开。
  const rendered = ref(props.open)
  let returnFocusTo: HTMLElement | null = null
  let pointerDownOnBackdrop = false

  /** 弹窗宽度预设；显式 width 优先。 */
  const SIZE_WIDTHS = {
    xs: 'min(92vw, 360px)',
    sm: 'min(92vw, 440px)',
    md: 'min(92vw, 560px)',
    lg: 'min(92vw, 640px)',
    xl: 'min(92vw, 780px)',
  } as const
  const resolvedWidth = computed(
    () => props.width || (props.size ? SIZE_WIDTHS[props.size] : 'min(92vw, 400px)'),
  )

  /** 弹窗与视口之间保留的间距；所有弹窗统一，不再逐弹窗覆盖。 */
  const OVERLAY_PADDING = 'var(--klc-space-24, 24px)'

  const modalStyle = computed(() => {
    if (props.presentation === 'fullscreen' || props.presentation === 'sheet') return {}
    return {
      '--base-modal-width': resolvedWidth.value,
      minWidth: props.minWidth
        ? `min(${props.minWidth}, calc(100vw - ${OVERLAY_PADDING} - ${OVERLAY_PADDING}))`
        : undefined,
      maxWidth: `calc(100vw - ${OVERLAY_PADDING} - ${OVERLAY_PADDING})`,
    }
  })

  async function openDialog(): Promise<void> {
    const active = document.activeElement
    if (!dialog.value?.open) {
      returnFocusTo = active instanceof HTMLElement && active !== document.body ? active : null
    }
    rendered.value = true
    await nextTick()
    const element = dialog.value
    if (element && !element.open && props.open) {
      element.showModal()
      if (props.initialFocus === 'container') focusContainer.value?.focus({ preventScroll: true })
    }
  }

  /** 关闭原生 dialog；内容在退场过渡结束后卸载。 */
  async function closeDialog(): Promise<void> {
    const element = dialog.value
    if (!element) {
      rendered.value = false
      return
    }
    if (element.open) element.close()
    restoreFocus(element)
    const animations = typeof element.getAnimations === 'function' ? element.getAnimations() : []
    await Promise.allSettled(animations.map((animation) => animation.finished))
    // 退场期间又被打开时保持渲染。
    if (!props.open) rendered.value = false
  }

  function restoreFocus(element: HTMLDialogElement): void {
    const target = returnFocusTo
    returnFocusTo = null
    const active = document.activeElement
    const focusLost = !active || active === document.body || element.contains(active)
    if (target?.isConnected && focusLost) target.focus()
  }

  /** 用户发起的关闭（Esc、关闭按钮、点击背景）。 */
  function requestClose(): void {
    if (props.open && props.dismiss !== 'locked') emit('update:open', false)
  }

  function onBackdropClick(): void {
    // 只有按下与抬起都在背景上才算点击背景，避免从内容拖选到背景时误关闭。
    const fromBackdrop = pointerDownOnBackdrop
    pointerDownOnBackdrop = false
    if (props.dismiss === 'auto' && fromBackdrop) requestClose()
  }

  /** 浏览器直接关闭（如 Chrome 对连续 Esc 的强制关闭）。 */
  function onNativeClose(): void {
    // close 事件异步派发：重新打开后到达的旧事件不能关闭新弹窗。
    if (!props.open || dialog.value?.open) return
    if (props.dismiss === 'locked') dialog.value?.showModal()
    else requestClose()
  }

  /** Tab 在对话框内循环。 */
  function trapTab(event: KeyboardEvent): void {
    const element = dialog.value
    if (!element) return
    const tabbables = getTabbables(element)
    if (tabbables.length === 0) {
      event.preventDefault()
      return
    }
    const first = tabbables[0]
    const last = tabbables[tabbables.length - 1]
    const active = document.activeElement
    if (
      event.shiftKey &&
      (active === first || active === element || active === focusContainer.value)
    ) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && active === last) {
      event.preventDefault()
      first?.focus()
    }
  }

  watch(
    () => props.open,
    (value) => (value ? openDialog() : closeDialog()),
  )
  onMounted(() => {
    if (props.open) void openDialog()
  })
  onBeforeUnmount(() => {
    const element = dialog.value
    if (element?.open) {
      element.close()
      restoreFocus(element)
    }
  })

  defineExpose({ dialog })
</script>

<style scoped>
  .base-modal {
    /* 弹窗内容横向内边距的唯一来源：Tab 文字、搜索框、正文与正文内滚动区都跟随它。 */
    --base-modal-content-inset: var(--klc-space-24, 24px);
    /* 弹窗正文的默认字号；控件通过组件变量跟随，不扩散到弹窗外。 */
    --base-button-font-size: var(--klc-text-copy-12-font-size, 12px);
    --form-control-font-size: var(--klc-text-copy-12-font-size, 12px);
    --base-textarea-font-size: var(--klc-text-copy-12-font-size, 12px);
    --base-textarea-line-height: var(--klc-text-copy-12-line-height, 16px);
    font-size: var(--klc-text-copy-12-font-size, 12px);
    line-height: var(--klc-text-copy-12-line-height, 16px);
    letter-spacing: var(--klc-text-copy-12-letter-spacing, 0);
    /* UA 的 modal 居中（inset: 0; margin: auto），静止时没有 transform，
       内部 position: fixed 的元素仍相对视口定位。 */
    margin: auto;
    width: var(--base-modal-width);
    max-height: min(var(--base-modal-max-height, 780px), calc(100dvh - 2 * var(--klc-space-24, 24px)));
    background: var(--base-modal-background, var(--klc-color-ui-surface));
    color: var(--klc-color-ui-text);
    border: 0;
    border-radius: var(--klc-radius-lg, 12px);
    box-shadow: var(--klc-elevation-3, 0 18px 48px rgb(0 0 0 / 0.15));
    /* Teleport 到 dialog 内的弹层可以越过对话框边界显示。 */
    overflow: visible;
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    padding: 0;
    opacity: 1;
    /* 静止时必须是 none：任何 translate/scale 值都会让 dialog 成为 fixed 后代的包含块。 */
    scale: none;
    translate: none;
    transition:
      opacity var(--klc-motion-dur-base) var(--klc-motion-ease-out),
      scale var(--klc-motion-dur-base) var(--klc-motion-ease-out),
      translate var(--klc-motion-dur-base) var(--klc-motion-ease-out),
      overlay var(--klc-motion-dur-base) allow-discrete,
      display var(--klc-motion-dur-base) allow-discrete;
  }


  .base-modal--draggable .base-header {
    cursor: move;
    touch-action: none;
    user-select: none;
  }

  .base-modal--dragging {
    transition: none;
    scale: none;
    translate: none;
  }

  /* 内容在圆角内裁剪；dialog 自身仍保持 visible，供内部弹层越过内容边界。 */
  .base-modal__surface {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-height: 0;
    overflow: hidden;
    border-radius: inherit;
  }

  /* container 初始焦点落点是中性的弹窗表面，不为其绘制控件焦点环。 */
  .base-modal__surface:focus {
    outline: none;
  }

  /* 退场：close() 后保持渲染直到过渡结束（display/overlay allow-discrete）。 */
  .base-modal:not([open]) {
    display: none;
    opacity: 0;
    scale: 0.98;
    translate: 0 8px;
    transition-duration: var(--klc-motion-dur-fast);
  }

  @starting-style {
    .base-modal[open] {
      opacity: 0;
      scale: 0.96;
      translate: 0 -10px;
    }
  }

  /* 遮罩只做变暗，不做背景模糊：模糊会让弹窗后的图表与面板糊成一片，细节难辨。 */
  .base-modal::backdrop {
    background: transparent;
    transition:
      background var(--klc-motion-dur-base) var(--klc-motion-ease-out),
      overlay var(--klc-motion-dur-base) allow-discrete,
      display var(--klc-motion-dur-base) allow-discrete;
  }

  .base-modal[open]::backdrop {
    /* 与 Agent 面板共用遮罩 token；未提供时回退到 30% 黑。 */
    background: var(--klc-color-agent-backdrop, rgb(0 0 0 / 0.3));
  }

  @starting-style {
    .base-modal[open]::backdrop {
      background: transparent;
    }
  }

/* 标题栏和操作栏共用紧凑高度，内容在栏内垂直居中。 */
  .base-header,
  .base-footer {
    box-sizing: border-box;
    height: calc(var(--klc-density-default, 32px) + 2 * var(--klc-space-4, 4px));
  }

  .base-header {
    position: relative;
    display: grid;
    /* 两侧等宽，关闭按钮和附加操作不改变标题的中心位置。 */
    grid-template-columns: minmax(0, 1fr) minmax(0, auto) minmax(0, 1fr);
    align-items: center;
    padding: var(--klc-space-8, 8px);
    flex-shrink: 0;
    gap: var(--klc-space-12, 12px);
  }

  .base-header-start {
    display: flex;
    grid-column: 1;
    grid-row: 1;
    align-items: center;
    justify-self: start;
    min-width: 0;
  }

  .base-header-left {
    display: flex;
    grid-column: 2;
    grid-row: 1;
    align-items: center;
    justify-content: center;
    gap: var(--klc-space-8, 8px);
    min-width: 0;
  }

  .base-title {
    margin: 0;
    font-size: var(--klc-text-label-13-font-size, 13px);
    color: var(--klc-color-ui-muted);
    line-height: var(--klc-text-label-16-line-height, 24px);
    letter-spacing: var(--klc-text-label-16-letter-spacing, normal);
    white-space: nowrap;
    text-align: center;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .base-header-right {
    /* 槽位图标按钮与关闭按钮共用尺寸，减少按钮内部留白造成的视觉间距。 */
    --base-modal-header-action-size: var(--klc-space-24, 24px);
    display: flex;
    grid-column: 3;
    grid-row: 1;
    justify-self: end;
    align-items: center;
    gap: 0;
    flex-shrink: 0;
  }

  .base-close-btn {
    --base-icon-button-size: var(--base-modal-header-action-size);
    --base-icon-button-icon-size: 14px;
    --base-icon-button-hover-bg: transparent;
  }

  .base-subheader {
    flex-shrink: 0;
    padding: var(--base-modal-content-inset);
  }

  .base-modal__tabs {
    --base-tabs-inset: var(--base-modal-content-inset);
    --search-field-inset: var(--base-modal-content-inset);
    flex-shrink: 0;
  }

  .base-body {
    flex: 1;
    min-height: 0;
    overflow: hidden;
    /* 正文默认贴边：横向和纵向安全区由内容自己持有。 */
    padding: 0;
  }

  /* 普通表单/正文需要弹窗统一安全区时开启；列表与自管理间距的内容保持贴边。 */
  .base-body--form,
  .base-body--fixed-form {
    padding: var(--base-modal-content-inset);
  }

  /* 列表正文把滚动交给内部 overlay 滚动区：正文必须成为纵向弹性容器，滚动区才拿到受约束高度。 */
  .base-body--list {
    display: flex;
    flex-direction: column;
  }

  .base-body--scroll,
  .base-body--form {
    overflow-y: auto;
  }

  /*
    尺寸过渡期间 dialog 的盒子比最终内容矮，此时的滚动条只是中间态伪影，
    还会挤掉内容宽度；收起它，等动画结束由最终尺寸决定是否出现。
  */
  .base-modal--resizing .base-body {
    overflow-y: hidden;
  }

  .base-footer {
    /*
      Footer 动作只保留文字：BaseButton 默认就是文字动作，动作条原语接管横向对齐，
      这里只接管高度；下拉触发器仍是色块反馈，所以单独把它那组变量清零。
    */
    --base-button-height: calc(var(--klc-density-default, 32px) - var(--klc-space-4, 4px));
    --control-button-active-background: transparent;
    --control-button-focus-background: transparent;
    --control-button-focus-shadow: none;
    --control-button-underline: '';

    position: relative;
    flex-shrink: 0;
  }


/* ── Responsive ── */
  @media (max-width: 480px) {
    .base-modal {
      min-width: 0;
      width: 100%;
      max-height: calc(100dvh - var(--klc-space-24, 24px));
    }
  }

  /* 全屏表面由宿主决定何时启用，覆盖所有居中浮层尺寸约束。 */
  .base-modal--fullscreen {
    inset: 0;
    width: 100dvw;
    height: 100dvh;
    min-width: 0;
    max-width: none;
    max-height: none;
    margin: 0;
    border-radius: 0;
    box-shadow: none;
  }

  /* 贴底 sheet 复用同一高度链：滚动区由自身 max-height 约束，短菜单按内容收缩、长菜单内部滚动。 */
  .base-modal--sheet {
    --base-modal-sheet-max-height: min(70dvh, calc(var(--klc-space-160) * 3));

    inset: auto 0 0 0;
    width: 100%;
    min-width: 0;
    max-width: none;
    max-height: var(--base-modal-sheet-max-height);
    margin: 0;
    border-radius: var(--klc-radius-lg) var(--klc-radius-lg) 0 0;
  }

  @starting-style {
    .base-modal--sheet[open] {
      opacity: 0;
      scale: none;
      translate: 0 var(--klc-space-12);
    }
  }
</style>
