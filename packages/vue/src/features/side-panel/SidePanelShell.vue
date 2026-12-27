<!-- 通用侧边面板：图表 + 互斥面板区 + 常驻侧边菜单栏；壳层不认识任何具体功能。 -->
<template>
  <div
    ref="shell"
    class="side-panel-shell"
    :class="{
      'side-panel-shell--open': activePanel !== null,
      'side-panel-shell--left': side === 'left',
      'side-panel-shell--compact': compact,
      'side-panel-shell--rail-hidden': railHidden,
      'side-panel-shell--resizing': resizing,
      'side-panel-shell--resize-ready': resizeReady,
    }"
    :style="shellStyle"
  >
    <div class="side-panel-shell__chart">
      <slot name="chart"></slot>
    </div>

    <button
      v-if="compact && activePanel"
      type="button"
      class="side-panel-shell__backdrop"
      aria-label="关闭侧边面板"
      @click="closePanel"
    ></button>

    <aside
      ref="panel"
      class="side-panel-shell__panel"
      :aria-label="activeLabel"
      @pointerdown="startResize"
      @pointermove="updateResizeCursor"
      @pointerleave="resizeReady = false"
    >
      <div
        v-for="item in mountedPanels"
        v-show="item.id === activePanel"
        :key="item.id"
        class="side-panel-shell__panel-body"
      >
        <slot
          :name="`panel-${item.id}`"
          :side="side"
          :close="closePanel"
          :toggle-side="toggleSide"
        />
      </div>
    </aside>

    <nav
      v-if="!railHidden"
      class="side-panel-shell__rail"
      aria-label="侧边菜单"
      @pointerover="onRailPointerOver"
      @pointerleave="hideRailHighlight"
      @focusin="onRailFocusIn"
      @focusout="hideRailHighlight"
    >
      <SlidingHighlight ref="railHighlight" />
      <BaseTooltip
        v-for="item in panels"
        :key="item.id"
        :content="item.label"
        :placement="side === 'right' ? 'left' : 'right'"
      >
        <button
          type="button"
          class="side-panel-shell__rail-button klc-motion-icon-feedback"
          :class="{ 'is-active': item.id === activePanel }"
          :aria-label="item.label"
          :aria-pressed="item.id === activePanel"
          @click="togglePanel(item.id)"
        >
          <component :is="item.icon" aria-hidden="true" />
        </button>
      </BaseTooltip>
      <div class="side-panel-shell__rail-footer">
        <BaseTooltip
          :content="sideToggleLabel"
          :placement="side === 'right' ? 'left' : 'right'"
        >
          <button
            type="button"
            class="side-panel-shell__rail-button klc-motion-icon-feedback"
            :aria-label="sideToggleLabel"
            @click="toggleSide"
          >
            <IconLayoutSidebarLeftExpand v-if="side === 'right'" aria-hidden="true" />
            <IconLayoutSidebarRightExpand v-else aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip
          v-if="railFooter"
          :content="railFooter.label"
          :placement="side === 'right' ? 'left' : 'right'"
        >
          <button
            type="button"
            class="side-panel-shell__rail-button klc-motion-icon-feedback"
            :aria-label="railFooter.label"
            @click="emit('railFooter')"
          >
            <component :is="railFooter.icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>
    </nav>
  </div>
</template>

<script setup lang="ts">
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SlidingHighlight from '@vue-src/components/common/SlidingHighlight.vue'
  import {
    IconLayoutSidebarLeftExpand24 as IconLayoutSidebarLeftExpand,
    IconLayoutSidebarRightExpand24 as IconLayoutSidebarRightExpand,
  } from '@vue-src/icons/index.js'
  import type { Component } from 'vue'
  import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
  import {
    activeSidePanelId,
    toggleSidePanel,
  } from './impl/sidePanelNavigation.js'
  import { useOrProvideNavigationService } from '@vue-src/features/navigation/index.js'
  import { useSlidingHighlight } from '../../composables/ui/useSlidingHighlight.js'
  import type {
    SidePanelDefinition,
    SidePanelSide,
    SidePanelSideStorage,
    SidePanelWidthStorage,
  } from './types.js'

  const MIN_PANEL_WIDTH = 360
  const MAX_PANEL_WIDTH = 640
  const DEFAULT_PANEL_WIDTH = 420
  /** 仅在工作区小于此宽度时改用覆盖面板，不随用户拖动面板宽度改变。 */
  const COMPACT_BREAKPOINT = 768
  /** 面板内侧边缘的拖拽命中区宽度。 */
  const RESIZE_HIT_PX = 8

  const props = withDefaults(
    defineProps<{
      /** 侧边菜单栏条目；数组顺序即菜单顺序。 */
      panels: ReadonlyArray<SidePanelDefinition>
      /** 首次挂载时展开的面板；不在 panels 中则忽略。 */
      initialPanel?: string | null
      /** 面板宽度持久化端口。 */
      widthStorage?: SidePanelWidthStorage
      /** 面板停靠侧持久化端口。 */
      sideStorage?: SidePanelSideStorage
      /** 侧栏底部的独立动作（不参与面板互斥），例如“设置”。 */
      railFooter?: { readonly label: string; readonly icon: Component }
      /** 移动端由顶部菜单驱动面板时隐藏常驻侧栏，让面板覆盖图表。 */
      railHidden?: boolean
    }>(),
    {
      initialPanel: null,
      widthStorage: undefined,
      sideStorage: undefined,
      railFooter: undefined,
      railHidden: false,
    },
  )

  const emit = defineEmits<{ (e: 'railFooter'): void }>()

  const shell = ref<HTMLElement | null>(null)
  const panel = ref<HTMLElement | null>(null)
  const railHighlight = ref<InstanceType<typeof SlidingHighlight> | null>(null)
  const navigation = useOrProvideNavigationService()
  /** 当前面板由导航层栈中的 panel 层派生，避免组件持有第二份开合状态。 */
  const activePanel = computed<string | null>(() =>
    activeSidePanelId(navigation.layers.value),
  )
  // 面板内容首次展开才挂载；之后只切换可见性，草稿与滚动位置不丢。
  const mountedPanels = shallowRef<ReadonlyArray<SidePanelDefinition>>([])
  const side = ref<SidePanelSide>('right')
  const sideToggleLabel = computed(() => (side.value === 'right' ? '切换到左侧' : '切换到右侧'))
  const width = ref(DEFAULT_PANEL_WIDTH)
  const resizing = ref(false)
  const resizeReady = ref(false)
  const compact = ref(false)
  const shellWidth = ref(0)
  let shellObserver: ResizeObserver | undefined

  /** 按工作区实际宽度切换窄屏布局。 */
  function syncCompact(): void {
    compact.value = shellWidth.value > 0 && shellWidth.value < COMPACT_BREAKPOINT
  }

  // 只发布面板宽度，轨道宽度由 CSS 依开合状态与停靠侧派生，避免同一数值两处来源。
  const shellStyle = computed(() => ({ '--side-panel-width': `${width.value}px` }))

  const activeLabel = computed(
    () => props.panels.find((item) => item.id === activePanel.value)?.label ?? '侧边面板',
  )

  /** 在打开的菜单项与收起之间切换；同一项再次点击即收起面板。 */
  function togglePanel(id: string): void {
    toggleSidePanel(navigation, id)
  }

  /** 关闭面板；导航服务会同时移除此层之上的浮层，保留内容挂载状态。 */
  function closePanel(): void {
    if (activePanel.value !== null) navigation.dismiss('panel')
  }

  const {
    onPointerOver: onRailPointerOver,
    onFocusIn: onRailFocusIn,
    hide: hideRailHighlight,
  } = useSlidingHighlight(railHighlight, (target) =>
    target.closest<HTMLElement>('.side-panel-shell__rail-button'),
  )

  // 首次展开时挂载面板内容；层栈恢复或初始面板都从同一份 activePanel 派生。
  watch(
    activePanel,
    (id) => {
      if (!id || mountedPanels.value.some((item) => item.id === id)) return
      const next = props.panels.find((item) => item.id === id)
      if (next) mountedPanels.value = [...mountedPanels.value, next]
    },
    { immediate: true },
  )

  onMounted(() => {
    const initial = props.initialPanel
    if (!initial || !props.panels.some((item) => item.id === initial)) return
    const top = navigation.layers.value.at(-1)
    if (activePanel.value === null && top === undefined) {
      navigation.push({ kind: 'panel', panelId: initial })
    }
  })

  /** 在左右停靠侧之间切换并保存偏好，存储失败不阻断布局交互。 */
  function toggleSide(): void {
    side.value = side.value === 'right' ? 'left' : 'right'
    try {
      props.sideStorage?.save(side.value)
    } catch {
      return
    }
  }

  /** 将宽度限制到允许范围，并返回整数像素值。 */
  function clampWidth(value: number): number {
    return Math.min(MAX_PANEL_WIDTH, Math.max(MIN_PANEL_WIDTH, Math.round(value)))
  }

  /** 通过宿主注入的存储保存当前宽度，存储失败不阻断布局交互。 */
  function persistWidth(): void {
    try {
      props.widthStorage?.save(width.value)
    } catch {
      return
    }
  }

  /** 根据停靠侧，用指针到对应容器边缘的距离更新面板宽度。 */
  function updatePanelFromPointer(event: PointerEvent): void {
    const bounds = shell.value?.getBoundingClientRect()
    if (!bounds) return
    width.value = clampWidth(
      side.value === 'right' ? bounds.right - event.clientX : event.clientX - bounds.left,
    )
  }

  /** 结束拖拽，移除文档级监听并保存最终宽度。 */
  function stopResize(): void {
    if (!resizing.value) return
    resizing.value = false
    document.removeEventListener('pointermove', updatePanelFromPointer)
    document.removeEventListener('pointerup', stopResize)
    document.removeEventListener('pointercancel', stopResize)
    persistWidth()
  }

  /** 右侧面板的拖拽命中区在左边缘，左侧面板在右边缘。 */
  function isPanelResizeTarget(clientX: number): boolean {
    const bounds = panel.value?.getBoundingClientRect()
    if (!bounds) return false
    return side.value === 'right'
      ? clientX - bounds.left <= RESIZE_HIT_PX
      : bounds.right - clientX <= RESIZE_HIT_PX
  }

  /** 仅在面板内侧边缘附近显示横向拖拽光标。 */
  function updateResizeCursor(event: PointerEvent): void {
    resizeReady.value = !compact.value && isPanelResizeTarget(event.clientX)
  }

  /** 仅在非紧凑且命中边缘时开始拖拽，拖拽期间由文档级监听接管。 */
  function startResize(event: PointerEvent): void {
    if (compact.value || !isPanelResizeTarget(event.clientX)) return
    event.preventDefault()
    resizing.value = true
    document.addEventListener('pointermove', updatePanelFromPointer)
    document.addEventListener('pointerup', stopResize)
    document.addEventListener('pointercancel', stopResize)
  }

  onMounted(() => {
    let storedWidth: number | null | undefined
    try {
      storedWidth = props.widthStorage?.load()
    } catch {
      storedWidth = undefined
    }
    if (typeof storedWidth === 'number' && Number.isFinite(storedWidth)) {
      width.value = clampWidth(storedWidth)
    }

    let storedSide: SidePanelSide | null | undefined
    try {
      storedSide = props.sideStorage?.load()
    } catch {
      storedSide = undefined
    }
    if (storedSide === 'left' || storedSide === 'right') side.value = storedSide

    if (shell.value) {
      shellWidth.value = shell.value.getBoundingClientRect().width
      syncCompact()
      shellObserver = new ResizeObserver(([entry]) => {
        if (!entry) return
        shellWidth.value = entry.contentRect.width
        syncCompact()
      })
      shellObserver.observe(shell.value)
    }
  })

  // 面板清单收缩（例如宿主关闭 Agent）时，已打开的面板不能继续显示。
  watch(
    () => props.panels,
    (panels) => {
      if (activePanel.value && !panels.some((item) => item.id === activePanel.value)) {
        navigation.dismiss('panel')
      }
      mountedPanels.value = mountedPanels.value.filter((item) =>
        panels.some((panelItem) => panelItem.id === item.id),
      )
    },
  )

  onBeforeUnmount(() => {
    shellObserver?.disconnect()
    stopResize()
  })
</script>

<style scoped>
  .side-panel-shell {
    --side-panel-rail-width: 44px;
    /* 面板轨道宽度：开启时等于面板宽度，关闭与紧凑模式下收为 0。 */
    --side-panel-track: 0px;

    width: 100%;
    height: 100%;
    min-width: 0;
    min-height: 0;
    position: relative;
    overflow: hidden;
    display: grid;
    /* 三列网格：图表、面板轨道、常驻菜单栏；菜单栏始终贴在最外侧。 */
    grid-template-columns: minmax(0, 1fr) var(--side-panel-track) var(--side-panel-rail-width);
    grid-template-rows: minmax(0, 1fr);
    background: var(--klc-color-ui-surround-background);
  }

  .side-panel-shell--open {
    --side-panel-track: var(--side-panel-width);
  }

  /* 左侧停靠时镜像三列顺序，图表仍占满剩余空间。 */
  .side-panel-shell--left {
    grid-template-columns: var(--side-panel-rail-width) var(--side-panel-track) minmax(0, 1fr);
  }

  /* 面板内容继承外壳的零字距，不再穿透改表单控件。 */
  .side-panel-shell {
    letter-spacing: 0;
  }

  /* 轨道宽度瞬间到位，只触发一次图表 resize；面板位移交给 compositor 的 transform。 */
  .side-panel-shell__chart {
    --kmap-chart-height: 100%;
    --kmap-chart-width: 100%;

    grid-column: 1;
    grid-row: 1;
    min-width: 0;
    min-height: 0;
    height: 100%;
    position: relative;
    overflow: hidden;
    background: var(--klc-color-ui-surround-background);
  }

  .side-panel-shell--left .side-panel-shell__chart {
    grid-column: 3;
  }

  /* 面板占轨道；贴外壳边缘固定，轨道收缩时不会横向跳位，关闭态滑到菜单栏下方隐藏。 */
  .side-panel-shell__panel {
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    grid-column: 2;
    grid-row: 1;
    justify-self: end;
    width: var(--side-panel-width);
    min-height: 0;
    box-sizing: border-box;
    z-index: var(--klc-z-index-chart-overlay);
    overflow: hidden;
    background: var(--klc-color-ui-surround-background);
    visibility: hidden;
    transform: translateX(100%);
    transition:
      transform var(--klc-motion-dur-slow) var(--klc-motion-ease-drawer),
      visibility 0s linear var(--klc-motion-dur-slow);
  }

  .side-panel-shell--left .side-panel-shell__panel {
    justify-self: start;
    transform: translateX(-100%);
  }

  .side-panel-shell--open .side-panel-shell__panel {
    visibility: visible;
    /* 动画结束后退出 transform 合成层，避免文字持续使用纹理栅格化。 */
    transform: none;
    transition:
      transform var(--klc-motion-dur-slow) var(--klc-motion-ease-drawer),
      visibility 0s;
  }

  .side-panel-shell__panel-body {
    height: 100%;
    min-height: 0;
  }

  /* 侧栏内容自身提供留白：用变量把页签容器的左右内边距压掉，不改组件内部样式。 */
  .side-panel-shell__panel {
    --base-tabs-inline-padding: 0;
  }

  /* 悬浮在面板内侧边缘时提示左右拖拽。 */
  .side-panel-shell--resize-ready .side-panel-shell__panel {
    cursor: ew-resize;
  }

  /* 常驻菜单栏：外层边缘固定，面板滑入时从其下方穿过。 */
  .side-panel-shell__rail {
    position: relative;
    grid-column: 3;
    grid-row: 1;
    z-index: var(--klc-z-index-sticky);
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    box-sizing: border-box;
    padding: var(--klc-space-8, 8px) 0;
    background: var(--klc-color-ui-surround-background);
    user-select: none;
  }

  /* 独立动作贴住侧栏底部，不参与面板互斥。 */
  .side-panel-shell__rail-footer {
    margin-top: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--klc-space-4, 4px);
  }

  .side-panel-shell--left .side-panel-shell__rail {
    grid-column: 1;
  }

  /* 菜单按钮与图表左侧工具栏同形：圆角方块，悬停由滑动高亮块提示。 */
  .side-panel-shell__rail-button {
    position: relative;
    z-index: 1;
    width: 34px;
    height: 34px;
    box-sizing: border-box;
    display: inline-grid;
    place-items: center;
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--klc-radius-sm, 6px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
    transition: color 0.15s ease;
  }

  .side-panel-shell__rail-button:focus-visible {
    color: var(--klc-color-ui-text);
    outline: none;
  }

  .side-panel-shell__rail-button.is-active {
    --klc-icon-feedback-color: currentColor;
    --klc-icon-feedback-hover-color: currentColor;
    /* 面板导航的当前项：保持零厚度平面选中底色，不引入投影厚度。 */
    background: var(--klc-color-ui-selected);
    color: var(--klc-color-ui-text);
  }

  /* 原生 24×24 1:1 物理像素网格渲染，零非整数缩放锯齿。 */
  .side-panel-shell__rail-button svg {
    width: 24px;
    height: 24px;
  }

  .side-panel-shell__backdrop {
    display: none;
  }

  .side-panel-shell--resizing,
  .side-panel-shell--resizing * {
    cursor: ew-resize !important;
    user-select: none !important;
  }

  /* 紧凑模式：面板改为覆盖层，紧贴菜单栏内侧展开，图表不被压缩。 */
  .side-panel-shell--compact {
    --side-panel-track: 0px;
  }

  .side-panel-shell--compact .side-panel-shell__backdrop {
    position: absolute;
    inset: 0 var(--side-panel-rail-width) 0 0;
    display: block;
    z-index: var(--klc-z-index-chart-overlay);
    border: 0;
    /* 全局遮罩 token：与 BaseModal 共用同一个来源。 */
    background: var(--klc-color-agent-backdrop);
  }

  .side-panel-shell--compact.side-panel-shell--left .side-panel-shell__backdrop {
    inset: 0 0 0 var(--side-panel-rail-width);
  }

  .side-panel-shell--compact .side-panel-shell__panel {
    position: absolute;
    /* 脱离零宽的面板轨道，以整个外壳作为绝对定位与百分比宽度的参照。 */
    grid-area: auto;
    justify-self: auto;
    top: 0;
    bottom: 0;
    right: var(--side-panel-rail-width);
    width: min(var(--side-panel-width), calc(100% - var(--side-panel-rail-width) - 28px));
    min-width: min(360px, calc(100% - var(--side-panel-rail-width) - 28px));
    z-index: var(--klc-z-index-chart-overlay);
    /* 全局面板投影 token：与 Agent 会话抽屉共用同一个来源。 */
    box-shadow: -12px 0 32px var(--klc-color-agent-panel-shadow);
  }

  .side-panel-shell--compact.side-panel-shell--left .side-panel-shell__panel {
    right: auto;
    left: var(--side-panel-rail-width);
    box-shadow: 12px 0 32px var(--klc-color-agent-panel-shadow);
  }

  /* 移动端顶部菜单替代常驻侧栏：隐藏轨道，面板覆盖图表可用区域。 */
  .side-panel-shell--rail-hidden {
    --side-panel-rail-width: 0px;

    grid-template-columns: minmax(0, 1fr) var(--side-panel-track);
  }

  .side-panel-shell--rail-hidden.side-panel-shell--left {
    grid-template-columns: var(--side-panel-track) minmax(0, 1fr);
  }

  .side-panel-shell--rail-hidden .side-panel-shell__chart {
    grid-column: 1;
  }

  .side-panel-shell--rail-hidden.side-panel-shell--left .side-panel-shell__chart {
    grid-column: 2;
  }

  .side-panel-shell--rail-hidden.side-panel-shell--left .side-panel-shell__panel {
    grid-column: 1;
  }

  .side-panel-shell--rail-hidden .side-panel-shell__rail {
    display: none;
  }

  .side-panel-shell--rail-hidden.side-panel-shell--compact .side-panel-shell__backdrop,
  .side-panel-shell--rail-hidden.side-panel-shell--compact.side-panel-shell--left
    .side-panel-shell__backdrop {
    inset: 0;
  }

  .side-panel-shell--rail-hidden.side-panel-shell--compact .side-panel-shell__panel,
  .side-panel-shell--rail-hidden.side-panel-shell--compact.side-panel-shell--left
    .side-panel-shell__panel {
    right: 0;
    left: 0;
    width: 100%;
    min-width: 0;
    box-shadow: none;
  }
</style>
