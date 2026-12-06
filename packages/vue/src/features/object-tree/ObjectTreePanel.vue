<!-- 对象树与数值窗面板：同面板双页签切换，对齐专业看盘终端的图层与十字线数值检视体验。 -->
<template>
  <section
    ref="panelRef"
    class="object-tree"
    :aria-label="activeTab === 'tree' ? '对象树' : '数值窗'"
  >
    <SidePanelHeader
      :title="activeTab === 'tree' ? '对象树' : '数值窗'"
      :count="activeTab === 'tree' ? totalCount : undefined"
    />

    <div class="object-tree__tabs">
      <BaseTabs v-model="activeTab" :tabs="PANEL_TABS" aria-label="对象树与数值窗切换" />
    </div>

    <template v-if="activeTab === 'tree'">
      <!-- 顶部落点固定在滚动区之上，长列表滚动后仍可直接拖到；无行可拖时不会出现。 -->
      <div
        v-if="canCreatePane"
        class="object-tree__new-pane object-tree__new-pane--top"
        :class="{ 'is-active': newPaneDropSide === 'above' }"
        @dragover="onNewPaneDragOver($event, 'above')"
        @drop="onNewPaneDrop($event, 'above')"
      >
        <div class="object-tree__new-pane-title">新窗口</div>
      </div>

      <BaseEmptyState v-if="isEmpty" size="compact">
        <template #icon><IconTablerStack2 /></template>
        当前没有可管理的对象
        <template #hint>添加指标或画线后会出现在这里</template>
      </BaseEmptyState>

      <div
        v-else
        class="object-tree__groups"
        @pointerover="onRowPointerOver"
        @pointerleave="hideRowHighlight"
        @focusin="onRowFocusIn"
        @focusout="hideRowHighlight"
      >
        <SlidingHighlight ref="highlight" class="object-tree__highlight" />
        <section v-for="group in visibleGroups" :key="group.paneId" class="object-group">
          <div v-if="group.title" class="object-group__divider" aria-hidden="true">
            <span class="object-group__title">{{ group.title }}</span>
          </div>
          <ul
            class="object-group__list"
            @dragover="onGroupDragOver($event, group, group.rows.length)"
            @drop="onDrop($event, group, group.rows.length)"
          >
            <li
              v-for="(row, index) in group.rows"
              :key="row.objectId"
              class="object-row"
              :class="{
                'is-hidden': !row.visible,
                'is-dragging': draggingId === row.objectId,
                'is-drop-before': isDropBefore(group, index),
                'is-drop-after': isDropAfter(group, index),
              }"
              tabindex="0"
              :draggable="canDrag(row)"
              @pointerdown="onRowPointerDown"
              @contextmenu="openRowContextMenu($event, row)"
              @dragstart="onDragStart($event, row)"
              @dragend="onDragEnd"
              @keydown="onRowKeydown($event, group, row)"
              @dragover.stop="onRowDragOver($event, group, index)"
              @drop.stop="onRowDrop($event, group, index)"
            >
              <component :is="iconOf(row)" class="object-row__icon" aria-hidden="true" />
              <span class="object-row__label" :title="row.label">{{ row.label }}</span>
              <span class="object-row__actions">
                <BaseTooltip
                  :content="visibilityHint(row)"
                  placement="bottom"
                  trigger-display="contents"
                >
                  <BaseIconButton
                    :label="visibilityHint(row)"
                    size="sm"
                    :disabled="!row.capabilities.hideable"
                    @click.stop="toggleVisible(row)"
                  >
                    <IconTablerEye v-if="row.visible" />
                    <IconTablerEyeOff v-else />
                  </BaseIconButton>
                </BaseTooltip>
                <BaseTooltip
                  v-if="row.capabilities.lockable"
                  :content="lockHint(row)"
                  placement="bottom"
                  trigger-display="contents"
                >
                  <BaseIconButton
                    :label="lockHint(row)"
                    size="sm"
                    :disabled="!row.capabilities.lockable"
                    @click.stop="toggleLocked(row)"
                  >
                    <IconTablerLock v-if="row.locked" />
                    <IconTablerLockOpen v-else />
                  </BaseIconButton>
                </BaseTooltip>
                <BaseTooltip
                  v-if="row.capabilities.removable"
                  content="删除"
                  placement="bottom"
                  trigger-display="contents"
                >
                  <BaseIconButton
                    label="删除"
                    size="sm"
                    tone="danger"
                    :disabled="row.locked"
                    @click.stop="removeRow(row)"
                  >
                    <IconTablerTrash />
                  </BaseIconButton>
                </BaseTooltip>
              </span>
            </li>
          </ul>
        </section>
        <div
          v-if="canCreatePane"
          class="object-tree__new-pane"
          :class="{ 'is-active': newPaneDropSide === 'below' }"
          @dragover="onNewPaneDragOver($event, 'below')"
          @drop="onNewPaneDrop($event, 'below')"
        >
          <div class="object-tree__new-pane-title">新窗口</div>
        </div>
      </div>
    </template>

    <template v-else>
      <BaseEmptyState v-if="!inspectedBar" size="compact">
        <template #icon><IconTablerCrosshair /></template>
        暂无可检视的行情数值
        <template #hint>加载品种后将自动同步十字线与最新 K 线读数</template>
      </BaseEmptyState>

      <div v-else class="data-window">
        <div class="data-window__status">
          <span class="data-window__symbol">{{ primarySymbolLabel }}</span>
          <span class="data-window__mode">{{ isCrosshairActive ? '十字线跟踪' : '最新 K 线' }}</span>
        </div>

        <dl class="data-window__list">
          <div v-for="field in barFields" :key="field.label" class="data-window__row">
            <dt class="data-window__key">{{ field.label }}</dt>
            <dd class="data-window__val" :class="field.toneClass">{{ field.value }}</dd>
          </div>
        </dl>

        <section
          v-for="ind in indicatorSections"
          :key="ind.key"
          class="data-window__section"
        >
          <div class="object-group__divider">
            <span class="object-group__title">{{ ind.title }}</span>
          </div>
          <dl class="data-window__list">
            <div v-for="(item, idx) in ind.items" :key="idx" class="data-window__row">
              <dt class="data-window__key">
                <span
                  v-if="item.color"
                  class="data-window__dot"
                  :style="{ backgroundColor: item.color }"
                  aria-hidden="true"
                />
                <span>{{ item.label }}</span>
              </dt>
              <dd class="data-window__val">{{ item.value }}</dd>
            </div>
          </dl>
        </section>
      </div>
    </template>

    <MenuSurface
      v-bind="contextMenu.bindings.value"
      label="图元菜单"
      :groups="contextMenuGroups"
      :restore-focus-to="panelRef"
      @select="onContextMenuSelect"
    />
  </section>
</template>

<script setup lang="ts">
  import type { PaneObjectRow, RenderObjectKind } from '@363045841yyt/klinechart-core'
  import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
  import BaseIconButton from '@vue-src/components/common/button/BaseIconButton.vue'
  import BaseEmptyState from '@vue-src/components/common/feedback/BaseEmptyState.vue'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import { useMenuAnchor } from '@vue-src/components/common/menu/useMenuAnchor.js'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SlidingHighlight from '@vue-src/components/common/SlidingHighlight.vue'
  import BaseTabs from '@vue-src/components/common/tabs/BaseTabs.vue'
  import { useControllerSignal } from '@vue-src/composables/chart/useControllerSignal.js'
  import { useSlidingHighlight } from '@vue-src/composables/ui/useSlidingHighlight.js'
  import { type Component, computed, ref, shallowRef, toRef, watch } from 'vue'
  import IconTablerChartLine from '~icons/tabler/chart-line'
  import IconTablerCrosshair from '~icons/tabler/crosshair'
  import IconTablerEye from '~icons/tabler/eye'
  import IconTablerEyeOff from '~icons/tabler/eye-off'
  import IconTablerLock from '~icons/tabler/lock'
  import IconTablerLockOpen from '~icons/tabler/lock-open'
  import IconTablerPencil from '~icons/tabler/pencil'
  import IconTablerStack2 from '~icons/tabler/stack-2'
  import IconTablerTrash from '~icons/tabler/trash'
  import SidePanelHeader from '../side-panel/SidePanelHeader.vue'
  import { useObjectTreeContextMenu } from './impl/useObjectTreeContextMenu.js'
  import { useObjectTreePanel } from './impl/useObjectTreePanel.js'

  type PanelTabId = 'tree' | 'data'

  const PANEL_TABS: ReadonlyArray<{ id: PanelTabId; label: string }> = [
    { id: 'tree', label: '对象树' },
    { id: 'data', label: '数值窗' },
  ]

  const props = withDefaults(
    defineProps<{
      /** 图表控制器；未就绪时面板显示空状态。 */
      controller?: ChartController | null
    }>(),
    { controller: null },
  )
  const activeTab = ref<PanelTabId>('tree')
  const controller = toRef(props, 'controller')
  const {
    groups,
    totalCount,
    isEmpty,
    canCreatePane,
    toggleVisible,
    toggleLocked,
    removeRow,
    canDrag,
    visibilityHint,
    lockHint,
    draggingId,
    newPaneDropSide,
    onDragStart,
    onRowPointerDown,
    onDragEnd,
    onRowDragOver,
    onGroupDragOver,
    onDrop,
    onRowDrop,
    onNewPaneDragOver,
    onNewPaneDrop,
    onRowKeydown,
    isDropBefore,
    isDropAfter,
  } = useObjectTreePanel(controller)

  // 图元行右键复用画布上的同一份图元菜单；非图元行不接管。
  const panelRef = ref<HTMLElement | null>(null)
  const contextMenu = useMenuAnchor()
  const { contextMenuGroups, openRowContextMenu, onContextMenuSelect } = useObjectTreeContextMenu(
    controller,
    contextMenu,
  )

  // 空 Pane 不渲染区块；Pane 之间只用分割线区分。
  const visibleGroups = computed(() => groups.value.filter((group) => group.rows.length > 0))

  const highlight = ref<InstanceType<typeof SlidingHighlight> | null>(null)
  // 拖动时收起高亮，避免落点指示与滑动块互相干扰。
  const {
    onPointerOver: onRowPointerOver,
    onFocusIn: onRowFocusIn,
    hide: hideRowHighlight,
  } = useSlidingHighlight(highlight, (target) =>
    draggingId.value ? null : target.closest<HTMLElement>('.object-row'),
  )

  /** 对象类型只决定行图标，操作能力由行自身声明。 */
  const KIND_ICONS: Readonly<Record<RenderObjectKind, Component>> = {
    system: IconTablerStack2,
    indicator: IconTablerChartLine,
    drawing: IconTablerPencil,
  }

  function iconOf(row: PaneObjectRow): Component {
    return KIND_ICONS[row.kind]
  }

  // ── 数值窗数据派生 ──
  const symbols = useControllerSignal(
    controller,
    (ctrl) => ctrl.symbols,
    () => [],
  )
  const data = useControllerSignal(
    controller,
    (ctrl) => ctrl.data,
    () => [],
  )
  const legendContext = useControllerSignal(
    controller,
    (ctrl) => ctrl.legend.context,
    () => null,
  )
  const legendRows = useControllerSignal(
    controller,
    (ctrl) => ctrl.legend.rows,
    () => [],
  )

  const primarySymbolLabel = computed(() => {
    const spec = symbols.value[0]
    if (!spec) return '未选择品种'
    const name =
      spec.instrument.name && spec.instrument.name !== spec.instrument.symbol
        ? ` · ${spec.instrument.name}`
        : ''
    return `${spec.instrument.symbol}${name}`
  })

  const isCrosshairActive = computed(() => Boolean(legendContext.value?.hasCrosshair))

  const inspectedBar = computed(() => {
    return legendContext.value?.bar ?? data.value.at(-1) ?? null
  })

  function formatPrice(val: number | undefined | null): string {
    if (val === undefined || val === null || !Number.isFinite(val)) return '—'
    const abs = Math.abs(val)
    if (abs >= 1000) return val.toFixed(2)
    if (abs >= 1) return val.toFixed(2)
    return val.toPrecision(4)
  }

  function formatCompactVolume(val: number | undefined | null): string {
    if (val === undefined || val === null || !Number.isFinite(val)) return '—'
    const abs = Math.abs(val)
    if (abs >= 1e8) return `${(val / 1e8).toFixed(2)}亿`
    if (abs >= 1e4) return `${(val / 1e4).toFixed(2)}万`
    return val.toLocaleString('en-US', { maximumFractionDigits: 2 })
  }

  function formatBarTime(ts: number): string {
    const d = new Date(ts)
    const y = d.getFullYear()
    const m = String(d.getMonth() + 1).padStart(2, '0')
    const day = String(d.getDate()).padStart(2, '0')
    const hh = String(d.getHours()).padStart(2, '0')
    const mm = String(d.getMinutes()).padStart(2, '0')
    return hh === '00' && mm === '00' ? `${y}-${m}-${day}` : `${y}-${m}-${day} ${hh}:${mm}`
  }

  const barFields = computed(() => {
    const bar = inspectedBar.value
    if (!bar) return []
    const ctxBar = legendContext.value?.currentBar
    const changeAmt = ctxBar?.change?.amount ?? bar.close - bar.open
    const base = bar.close - changeAmt
    const changePct = ctxBar?.change?.percent ?? (base !== 0 ? (changeAmt / base) * 100 : 0)
    const amplitude = bar.low > 0 ? ((bar.high - bar.low) / bar.low) * 100 : 0
    const toneClass = changeAmt > 0 ? 'is-up' : changeAmt < 0 ? 'is-down' : 'is-flat'
    const sign = changeAmt > 0 ? '+' : ''

    return [
      { label: '日期时间', value: formatBarTime(bar.timestamp), toneClass: '' },
      { label: '开盘价', value: formatPrice(bar.open), toneClass: '' },
      { label: '最高价', value: formatPrice(bar.high), toneClass: 'is-up' },
      { label: '最低价', value: formatPrice(bar.low), toneClass: 'is-down' },
      { label: '收盘价', value: formatPrice(bar.close), toneClass },
      { label: '涨跌额', value: `${sign}${formatPrice(changeAmt)}`, toneClass },
      { label: '涨跌幅', value: `${sign}${changePct.toFixed(2)}%`, toneClass },
      { label: '高低振幅', value: `${amplitude.toFixed(2)}%`, toneClass: '' },
      {
        label: '成交量',
        value: ctxBar?.volumeText ?? formatCompactVolume(bar.volume),
        toneClass: '',
      },
    ]
  })

  interface IndicatorReadoutSection {
    key: string
    title: string
    items: Array<{ label: string; value: string; color: string }>
  }

  const cachedIndicatorSections = shallowRef<ReadonlyArray<IndicatorReadoutSection>>([])

  const liveIndicatorSections = computed<ReadonlyArray<IndicatorReadoutSection>>(() => {
    return legendRows.value
      .filter((row) => Boolean(row.indicator) && !row.hidden && row.texts.length > 0)
      .map((row) => {
        const [headerSeg, ...rest] = row.texts
        const title = headerSeg?.text ?? row.indicator?.definitionId ?? '指标'
        const items = rest.map((seg, idx) => {
          const raw = seg.text.trim()
          const colonIdx = raw.indexOf(':')
          const spaceIdx = raw.indexOf(' ')
          if (colonIdx > 0) {
            return {
              label: raw.slice(0, colonIdx).trim(),
              value: raw.slice(colonIdx + 1).trim() || '—',
              color: seg.color,
            }
          }
          if (spaceIdx > 0) {
            return {
              label: raw.slice(0, spaceIdx).trim(),
              value: raw.slice(spaceIdx + 1).trim() || '—',
              color: seg.color,
            }
          }
          return {
            label: `读数 ${idx + 1}`,
            value: raw || '—',
            color: seg.color,
          }
        })
        return {
          key: row.key,
          title,
          items,
        }
      })
      .filter((sec) => sec.items.length > 0)
  })

  watch(
    liveIndicatorSections,
    (next) => {
      if (next.length > 0) {
        cachedIndicatorSections.value = next
      } else if (legendRows.value.every((row) => !row.indicator || row.hidden)) {
        cachedIndicatorSections.value = []
      }
    },
    { immediate: true },
  )

  const indicatorSections = computed(() =>
    liveIndicatorSections.value.length > 0
      ? liveIndicatorSections.value
      : cachedIndicatorSections.value,
  )
</script>

<style scoped>
  .object-tree {
    display: flex;
    flex-direction: column;
    box-sizing: border-box;
    height: 100%;
    min-height: 0;
    color: var(--klc-color-ui-text);
    font-size: var(--klc-text-12-font-size, 12px);
  }

  .object-tree__tabs {
    flex: 0 0 auto;
    padding-inline: var(--klc-space-12, 12px);
  }

  .object-tree__groups {
    position: relative;
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    min-height: 0;
    padding: var(--klc-space-4, 4px) 0 var(--klc-space-8, 8px);
    overflow-y: auto;
    overscroll-behavior-y: contain;
  }

  /* 行背景由滑动高亮统一提供：直角、通栏。 */
  .object-tree__highlight {
    --sliding-highlight-radius: 0;
  }

  /* Pane 之间的分割线与右键菜单同款：线不画到头，标题居中放在线中间。 */
  .object-group {
    flex: 0 0 auto;
  }

  .object-group + .object-group {
    margin-top: var(--klc-space-2, 2px);
  }

  .object-group__divider {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-8, 8px) var(--klc-space-8, 8px)
      var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: var(--klc-space-16, 16px);
  }

  .object-group__divider::before,
  .object-group__divider::after {
    flex: 1 1 auto;
    border-top: 1px solid var(--klc-color-border-light);
    content: '';
  }

  /* 两端分割线：线一侧整块区域都是“新建 Pane”的落点。 */
  .object-tree__new-pane {
    position: relative;
    flex: 1 1 auto;
    min-height: var(--klc-space-32, 32px);
    margin-top: var(--klc-space-4, 4px);
  }

  /* 顶部落点只占分割线本身，剩余高度留给分组列表。 */
  .object-tree__new-pane--top {
    flex: 0 0 auto;
    margin-top: 0;
    margin-bottom: var(--klc-space-4, 4px);
  }

  .object-tree__new-pane-title {
    display: flex;
    align-items: center;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-8, 8px) var(--klc-space-8, 8px)
      var(--klc-space-4, 4px);
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
    line-height: var(--klc-space-16, 16px);
    transition: color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  /* 顶部分割线的标题靠近线的下方，与底部的留白方向相反。 */
  .object-tree__new-pane--top .object-tree__new-pane-title {
    padding: var(--klc-space-4, 4px) var(--klc-space-8, 8px)
      var(--klc-space-8, 8px);
  }

  .object-tree__new-pane-title::before,
  .object-tree__new-pane-title::after {
    flex: 1 1 auto;
    border-top: 1px solid var(--klc-color-border-light);
    content: '';
    transition: border-color var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .object-tree__new-pane.is-active .object-tree__new-pane-title {
    color: var(--klc-color-ui-accent);
  }

  .object-tree__new-pane.is-active .object-tree__new-pane-title::before,
  .object-tree__new-pane.is-active .object-tree__new-pane-title::after {
    border-top-color: var(--klc-color-ui-accent);
  }

  .object-group__list {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .object-row {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: var(--klc-space-4, 4px);
    min-height: var(--klc-space-32, 32px);
    padding: var(--klc-space-2, 2px) var(--klc-space-4, 4px)
      var(--klc-space-2, 2px) var(--klc-space-8, 8px);
    border-radius: 0;
    outline: none;
    user-select: none;
  }

  .object-row:focus-visible {
    box-shadow: inset 0 0 0 1px var(--klc-color-ui-accent);
  }

  .object-row.is-hidden .object-row__label {
    color: var(--klc-color-ui-muted);
  }

  .object-row.is-dragging {
    opacity: 0.5;
  }

  .object-row.is-drop-before::before,
  .object-row.is-drop-after::after {
    position: absolute;
    right: 0;
    left: 0;
    border-top: 2px solid var(--klc-color-ui-accent);
    content: '';
  }

  .object-row.is-drop-before::before {
    top: -1px;
  }

  .object-row.is-drop-after::after {
    bottom: -1px;
  }

  .object-row[draggable='true'] {
    cursor: grab;
  }

  .object-row[draggable='true']:active {
    cursor: grabbing;
  }

  .object-row__icon {
    flex: 0 0 auto;
    width: var(--klc-space-14, 14px);
    height: var(--klc-space-14, 14px);
    color: var(--klc-color-ui-muted);
  }

  .object-row__label {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .object-row__actions {
    display: flex;
    flex: 0 0 auto;
    align-items: center;
    gap: var(--klc-space-2, 2px);
    opacity: 0;
    pointer-events: none;
    --base-icon-button-hover-bg: transparent;
    transition: opacity var(--klc-motion-dur-fast) var(--klc-motion-ease-standard);
  }

  .object-row:hover .object-row__actions,
  .object-row:focus-within .object-row__actions {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: none) {
    .object-row__actions {
      opacity: 1;
      pointer-events: auto;
    }
  }

  /* ── 数值窗样式：通栏无卡片嵌套，等宽数字右对齐 ── */
  .data-window {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding: var(--klc-space-6, 6px) 0 var(--klc-space-12, 12px);
    overscroll-behavior-y: contain;
  }

  .data-window__status {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-4, 4px) var(--klc-space-12, 12px) var(--klc-space-6, 6px);
    border-bottom: 1px solid var(--klc-color-border-light);
  }

  .data-window__symbol {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--klc-color-ui-text);
  }

  .data-window__mode {
    flex: 0 0 auto;
    color: var(--klc-color-ui-muted);
    font-size: var(--klc-text-label-12-font-size, 11px);
  }

  .data-window__list {
    margin: 0;
    padding: var(--klc-space-4, 4px) 0 0;
  }

  .data-window__row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--klc-space-8, 8px);
    padding: var(--klc-space-4, 4px) var(--klc-space-12, 12px);
    line-height: 18px;
  }

  .data-window__row:hover {
    background: var(--klc-color-ui-hover);
  }

  .data-window__key {
    display: inline-flex;
    align-items: center;
    gap: var(--klc-space-6, 6px);
    min-width: 0;
    color: var(--klc-color-ui-muted);
  }

  .data-window__dot {
    width: 6px;
    height: 6px;
    border-radius: var(--klc-radius-full, 9999px);
    flex: 0 0 auto;
  }

  .data-window__val {
    margin: 0;
    color: var(--klc-color-ui-text);
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
    text-align: right;
    white-space: nowrap;
  }

  .data-window__val.is-up {
    color: var(--klc-color-performance-positive);
  }

  .data-window__val.is-down {
    color: var(--klc-color-performance-negative);
  }

  .data-window__val.is-flat {
    color: var(--klc-color-performance-neutral);
  }

  .data-window__section {
    margin-top: var(--klc-space-4, 4px);
  }
</style>
