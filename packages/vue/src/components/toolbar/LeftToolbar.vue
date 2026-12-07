<template>
  <nav
    class="left-toolbar"
    aria-label="图表工具栏"
    @pointerover="onPointerOver"
    @pointerleave="hideHighlight"
    @focusin="onFocusIn"
    @focusout="hideHighlight"
  >
    <SlidingHighlight ref="highlight" />
    <div class="left-toolbar__group">
      <BaseTooltip v-if="scriptsEnabled !== false" content="代码编辑器">
        <button
          type="button"
          class="left-toolbar__button"
          aria-label="代码编辑器"
          :disabled="!scriptsReady"
          @click="emit('openScriptEditor')"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
        >
          <IconTablerCode class="tool-icon" aria-hidden="true" />
        </button>
      </BaseTooltip>
    </div>

    <span class="left-toolbar__divider"></span>

    <div class="left-toolbar__group">
      <div v-for="tool in primaryTools" :key="tool.kind === 'tool' ? tool.id : tool.group.id" class="tool-item">
        <BaseTooltip :content="entryTitle(tool)" :disabled="menuOpen">
          <button
            type="button"
            class="left-toolbar__button"
            :class="{ active: isEntryActive(tool) }"
            :aria-label="entryTitle(tool)"
            @click="selectEntry(tool)"
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
          >
            <component :is="entryIcon(tool)" class="tool-icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip
          v-if="tool.kind === 'drawing-group'"
          :content="`${entryTitle(tool)}工具`"
          :disabled="menuOpen"
        >
          <button
            type="button"
            class="tool-item__expand"
            :aria-label="`${entryTitle(tool)}工具`"
            :aria-expanded="openGroup === tool"
            @click="openGroupMenu(tool, $event)"
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
          >
            <IconTablerChevronRight class="tool-item__expand-icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>
    </div>

    <span class="left-toolbar__divider"></span>

    <div class="left-toolbar__group">
      <div class="tool-item">
        <BaseTooltip :content="`磁吸：${magnetSelection.title}`" :disabled="menuOpen">
          <button
            type="button"
            class="left-toolbar__button"
            :class="{ active: magnetMode !== MagnetMode.Off }"
            :aria-label="`磁吸：${magnetSelection.title}`"
            :aria-pressed="magnetMode !== MagnetMode.Off"
            @click="toggleMagnet"
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
          >
            <component :is="magnetSelection.icon" class="tool-icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip content="磁吸选项" :disabled="menuOpen">
          <button
            type="button"
            class="tool-item__expand"
            aria-label="磁吸选项"
            :aria-expanded="openGroup === magnetGroup"
            @click="openGroupMenu(magnetGroup, $event)"
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
          >
            <IconTablerChevronRight class="tool-item__expand-icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>
    </div>

    <div class="left-toolbar__group">
      <BaseTooltip :content="continuousDrawing ? '关闭连续绘图' : '开启连续绘图'">
        <button
          type="button"
          class="left-toolbar__button"
          :class="{ active: continuousDrawing }"
          aria-label="连续绘图"
          :aria-pressed="continuousDrawing"
          @click="emit('setContinuousDrawing', !continuousDrawing)"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
        >
          <IconTablerPencil class="tool-icon" aria-hidden="true" />
        </button>
      </BaseTooltip>
    </div>

    <span class="left-toolbar__divider"></span>

    <div class="left-toolbar__group">
      <BaseTooltip :content="globalDrawingLocked ? '解锁全部图元' : '锁定全部图元'">
        <button
          type="button"
          class="left-toolbar__button"
          :class="{ active: globalDrawingLocked }"
          :aria-label="globalDrawingLocked ? '解锁全部图元' : '锁定全部图元'"
          :disabled="!hasDrawings && !globalDrawingLocked"
          @click="toggleGlobalDrawingLock"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
        >
          <IconTablerLock v-if="globalDrawingLocked" class="tool-icon" aria-hidden="true" />
          <IconTablerLockOpen v-else class="tool-icon" aria-hidden="true" />
        </button>
      </BaseTooltip>
      <BaseTooltip :content="allDrawingsHidden ? '显示所有图元' : '隐藏所有图元'">
        <button
          type="button"
          class="left-toolbar__button"
          :class="{ active: allDrawingsHidden }"
          :aria-label="allDrawingsHidden ? '显示所有图元' : '隐藏所有图元'"
          :aria-pressed="allDrawingsHidden"
          :disabled="!hasDrawings"
          @click="emit('setAllDrawingsVisible', allDrawingsHidden)"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
        >
          <IconTablerEyeOff v-if="allDrawingsHidden" class="tool-icon" aria-hidden="true" />
          <IconTablerEye v-else class="tool-icon" aria-hidden="true" />
        </button>
      </BaseTooltip>
    </div>

    <div class="left-toolbar__group">
      <div class="tool-item">
        <BaseTooltip :content="selectedDeleteTool.title" :disabled="menuOpen">
          <button
            type="button"
            class="left-toolbar__button"
            :aria-label="selectedDeleteTool.title"
            :disabled="selectedDeleteTool.id === 'drawings' ? !hasDrawings : !hasIndicators"
            @click="runDelete(selectedDeleteTool.id)"
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
          >
            <component :is="selectedDeleteTool.icon" class="tool-icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
        <BaseTooltip content="删除选项" :disabled="menuOpen">
          <button
            type="button"
            class="tool-item__expand"
            aria-label="删除选项"
            :aria-expanded="openGroup === deleteGroup"
            :disabled="!hasDrawings && !hasIndicators"
            @click="openGroupMenu(deleteGroup, $event)"
            @pointerdown.stop
            @pointermove.stop
            @pointerup.stop
          >
            <IconTablerChevronRight class="tool-item__expand-icon" aria-hidden="true" />
          </button>
        </BaseTooltip>
      </div>
    </div>

    <span class="left-toolbar__divider"></span>

    <div class="left-toolbar__group left-toolbar__group--bottom">
      <BaseTooltip>
        <template #content>
          <span class="github-tooltip">
            <span class="github-tooltip__meta">
              <span class="github-tooltip__label">Vue</span>
              <span class="github-tooltip__value">{{ VERSION }}</span>
              <span class="github-tooltip__label">Core</span>
              <span class="github-tooltip__value">{{ CORE_VERSION }}</span>
              <span class="github-tooltip__label">Commit</span>
              <span class="github-tooltip__value">{{ COMMIT_HASH }}</span>
              <span class="github-tooltip__time">{{ COMMIT_TIME }}</span>
            </span>
          </span>
        </template>
        <a
          class="left-toolbar__button"
          :href="PROJECT_REPOSITORY_URL"
          target="_blank"
          rel="noopener noreferrer"
          aria-label="GitHub"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
        >
          <IconTablerBrandGithub class="tool-icon" aria-hidden="true" />
        </a>
      </BaseTooltip>
      <CommandTooltip content="命令面板" command="palette.open">
        <button
          type="button"
          class="left-toolbar__button"
          aria-label="命令面板"
          @click="emit('openCommandPalette')"
          @pointerdown.stop
          @pointermove.stop
          @pointerup.stop
        >
          <IconTablerCommand class="tool-icon" aria-hidden="true" />
        </button>
      </CommandTooltip>
    </div>

  </nav>

  <MenuSurface
    :open="menuOpen"
    :anchor="menuAnchor"
    :label="openGroup ? entryTitle(openGroup) : '工具菜单'"
    :groups="openGroup ? menuGroups(openGroup) : []"
    :restore-focus-to="groupMenu?.trigger ?? null"
    @update:open="onMenuOpenChange"
    @select="onGroupMenuSelect"
  />
</template>

<script setup lang="ts">
  import type { ChartSettings } from '@363045841yyt/klinechart-core/config'
  import {
    type ActiveMagnetMode,
    BOX_SELECT_DRAWING_TOOL_ID,
    CURSOR_DRAWING_TOOL_ID,
    MagnetMode,
  } from '@363045841yyt/klinechart-core/controllers'
  import type {
    DrawingGroupId,
    DrawingToolbarGroupId,
  } from '@363045841yyt/klinechart-core/engine/drawing'
  import CommandTooltip from '@vue-src/components/commands/CommandTooltip.vue'
  import type {
    DropMenuGroup,
    DropMenuItem,
    MenuAnchor,
  } from '@vue-src/components/common/menu/dropMenuTypes.js'
  import MenuSurface from '@vue-src/components/common/menu/MenuSurface.vue'
  import BaseTooltip from '@vue-src/components/common/overlay/BaseTooltip.vue'
  import SlidingHighlight from '@vue-src/components/common/SlidingHighlight.vue'
  import { DRAWING_TOOL_ICONS } from '@vue-src/components/toolbar/icons/drawingToolIcons.js'
  import { useSlidingHighlight } from '@vue-src/composables/ui/useSlidingHighlight.js'
  import { setCanvasProfilerEnabled } from '@vue-src/debug/canvasProfiler.js'
  import { PROJECT_REPOSITORY_URL } from '@vue-src/productLinks.js'
  import { COMMIT_HASH, COMMIT_TIME, CORE_VERSION, VERSION } from '@vue-src/version.js'
  import { type Component, computed, ref, shallowRef, toRef, watch } from 'vue'
  import IconTablerArrowsHorizontal from '~icons/tabler/arrows-horizontal'
  import IconTablerBrandGithub from '~icons/tabler/brand-github'
  import IconTablerChevronRight from '~icons/tabler/chevron-right'
  import IconTablerCode from '~icons/tabler/code'
  import IconTablerCommand from '~icons/tabler/command'
  import IconTablerEraser from '~icons/tabler/eraser'
  import IconTablerEye from '~icons/tabler/eye'
  import IconTablerEyeOff from '~icons/tabler/eye-off'
  import IconTablerLock from '~icons/tabler/lock'
  import IconTablerLockOpen from '~icons/tabler/lock-open'
  import IconTablerMagnet from '~icons/tabler/magnet'
  import IconTablerMagnetFilled from '~icons/tabler/magnet-filled'
  import IconTablerMagnetOff from '~icons/tabler/magnet-off'
  import IconTablerMarquee2 from '~icons/tabler/marquee-2'
  import IconTablerMathFunction from '~icons/tabler/math-function'
  import IconTablerPencil from '~icons/tabler/pencil'
  import IconTablerPointer from '~icons/tabler/pointer'
  import {
    type DrawingGroupEntry,
    drawingGroupTools,
    type ToolbarEntry,
    type ToolbarOption,
    useDrawingToolbar,
  } from './useDrawingToolbar.js'
  import { RANGE_SELECT_UI_TOOL_ID } from './toolbarToolIds.js'

  /** 删除组的两条命令。 */
  type DeleteCommand = 'drawings' | 'indicators'

  /** 磁吸组：子项 id 就是 MagnetMode；组 id 由 kind 唯一确定。 */
  interface MagnetGroupEntry {
    readonly kind: 'magnet-group'
    readonly title: string
    readonly options: readonly ToolbarOption<MagnetMode>[]
  }

  /** 删除组：子项是命令而不是绘图工具。 */
  interface DeleteGroupEntry {
    readonly kind: 'delete-group'
    readonly title: string
    readonly options: readonly ToolbarOption<DeleteCommand>[]
  }

  type ActionGroupEntry = MagnetGroupEntry | DeleteGroupEntry
  type MenuGroupEntry = DrawingGroupEntry | ActionGroupEntry

  /** 命令组在菜单事件里的稳定 id；绘图大类用 core 的 group.id。 */
  const MAGNET_GROUP_ID = 'magnet'
  const DELETE_GROUP_ID = 'delete'

  /** 当前展开的组菜单；组与触发器同生共死，关闭时整体清空。 */
  interface GroupMenuState {
    readonly group: MenuGroupEntry
    readonly trigger: HTMLElement
  }

  const emit = defineEmits<{
    (e: 'selectTool', toolId: string): void
    (e: 'setMagnetMode', mode: MagnetMode): void
    (e: 'setContinuousDrawing', enabled: boolean): void
    (e: 'openScriptEditor'): void
    (e: 'clearDrawings'): void
    (e: 'clearIndicators'): void
    (e: 'setGlobalDrawingLock', locked: boolean): void
    (e: 'setAllDrawingsVisible', visible: boolean): void
    (e: 'openCommandPalette'): void
  }>()

  const props = withDefaults(
    defineProps<{
      scriptsEnabled?: boolean
      /** 脚本服务是否就绪；未就绪时按钮常驻但禁用，避免首屏插入按钮挤动下方分组。 */
      scriptsReady?: boolean
      effectiveSettings?: ChartSettings
      /** Core 当前 drawingTool；图标、勾选与高亮全部由它派生，组件只上报选择意图。 */
      drawingToolId?: string
      magnetMode?: MagnetMode
      continuousDrawing?: boolean
      /** 是否存在已确认图元；无图元且未锁定时禁用全部锁定按钮 */
      hasDrawings?: boolean
      hasIndicators?: boolean
      allDrawingsHidden?: boolean
      /** 全局绘图锁定状态：为 true 时全部图元不可移动 */
      globalDrawingLocked?: boolean
      /** range-select 本地模式 */
      isRangeSelectMode?: boolean
      /** 当前图表视图不可用的绘图工具；只影响展示，不改 Core 注册表。 */
      hiddenTools?: ReadonlyArray<string>
    }>(),
    {
      drawingToolId: CURSOR_DRAWING_TOOL_ID,
      magnetMode: MagnetMode.Off,
      scriptsReady: true,
    },
  )

  /** 选择模型：active 只来自 prop，组历史由 composable 单向维护。 */
  const activeToolId = toRef(props, 'drawingToolId')
  const { groups, primaryTool } = useDrawingToolbar(activeToolId)

  /** 当前视图不可用的工具从分组与菜单里移除；视图切换后组随之重算。 */
  const visibleGroups = computed(() => {
    const hidden = new Set(props.hiddenTools ?? [])
    return groups
      .map((group) => ({
        ...group,
        sections: group.sections
          .map((section) => ({
            ...section,
            tools: section.tools.filter((tool) => !hidden.has(tool.kind)),
          }))
          .filter((section) => section.tools.length > 0),
      }))
      .filter((group) => group.sections.length > 0)
  })

  /** 一级按钮：固定 UI 工具 + core 绘图大类 + 区间选择。 */
  const primaryTools = computed<readonly ToolbarEntry[]>(() => [
    { kind: 'tool', id: CURSOR_DRAWING_TOOL_ID, title: '光标', icon: IconTablerPointer },
    { kind: 'tool', id: BOX_SELECT_DRAWING_TOOL_ID, title: '框选', icon: IconTablerMarquee2 },
    ...visibleGroups.value.map((group): DrawingGroupEntry => ({ kind: 'drawing-group', group })),
    {
      kind: 'tool',
      id: RANGE_SELECT_UI_TOOL_ID,
      title: '区间选择',
      icon: IconTablerArrowsHorizontal,
    },
  ])

  const DELETE_OPTIONS = {
    drawings: { id: 'drawings', title: '删除所有绘图', icon: IconTablerEraser },
    indicators: { id: 'indicators', title: '移除所有指标', icon: IconTablerMathFunction },
  } satisfies Record<DeleteCommand, ToolbarOption<DeleteCommand>>
  const deleteGroup: DeleteGroupEntry = {
    kind: 'delete-group',
    title: '删除',
    options: Object.values(DELETE_OPTIONS),
  }

  const MAGNET_OPTIONS = {
    [MagnetMode.Strong]: {
      id: MagnetMode.Strong,
      title: '强磁铁',
      icon: IconTablerMagnetFilled,
    },
    [MagnetMode.Weak]: { id: MagnetMode.Weak, title: '弱磁铁', icon: IconTablerMagnet },
    [MagnetMode.Off]: { id: MagnetMode.Off, title: '关闭磁吸', icon: IconTablerMagnetOff },
  } satisfies Record<MagnetMode, ToolbarOption<MagnetMode>>
  const magnetGroup: MagnetGroupEntry = {
    kind: 'magnet-group',
    title: '磁吸',
    options: Object.values(MAGNET_OPTIONS),
  }

  const selectedDeleteCommand = ref<DeleteCommand>('drawings')
  const selectedDeleteTool = computed(() => DELETE_OPTIONS[selectedDeleteCommand.value])
  const magnetSelection = computed(() => MAGNET_OPTIONS[props.magnetMode])
  /** 主按钮下次开启磁吸时恢复的档位（off 不计入）。 */
  const lastActiveMagnetMode = ref<ActiveMagnetMode>(MagnetMode.Strong)

  /** 菜单分组 id 带一级大类前缀，section 级选中事件可还原一级组。 */
  function menuGroupId(entry: DrawingGroupEntry, sectionId: DrawingGroupId): string {
    return `${entry.group.id}:${sectionId}`
  }

  /** section 级菜单分组 id → 一级组；选择不再依赖打开时的组快照。 */
  function buildMenuEntryIndex(): ReadonlyMap<string, MenuGroupEntry> {
    const index = new Map<string, MenuGroupEntry>()
    for (const entry of primaryTools.value) {
      if (entry.kind !== 'drawing-group') continue
      for (const section of entry.group.sections) {
        index.set(menuGroupId(entry, section.id), entry)
      }
    }
    index.set(MAGNET_GROUP_ID, magnetGroup)
    index.set(DELETE_GROUP_ID, deleteGroup)
    return index
  }
  const MENU_ENTRY_BY_GROUP_ID = buildMenuEntryIndex()

  const groupMenu = shallowRef<GroupMenuState | null>(null)
  const openGroup = computed(() => groupMenu.value?.group ?? null)
  const menuOpen = computed(() => groupMenu.value !== null)
  // 锚点只由触发器位置派生，不进入状态；打开瞬间读取一次并随触发器移动更新。
  const menuAnchor = computed<MenuAnchor | null>(() => {
    const trigger = groupMenu.value?.trigger
    if (!trigger) return null
    const bounds = trigger.getBoundingClientRect()
    return { kind: 'point', x: bounds.right + 4, y: bounds.top }
  })

  /** 高亮 id：range 模式优先，否则 Core 当前工具；组件不持有本地选中副本。 */
  const highlightToolId = computed(() =>
    props.isRangeSelectMode ? RANGE_SELECT_UI_TOOL_ID : props.drawingToolId,
  )

  const highlight = ref<InstanceType<typeof SlidingHighlight> | null>(null)
  // 主按钮优先；展开箭头命中时高亮其所属按钮。
  const {
    onPointerOver,
    onFocusIn,
    hide: hideHighlight,
  } = useSlidingHighlight(
    highlight,
    (target) =>
      target.closest<HTMLElement>('.left-toolbar__button') ??
      target
        .closest<HTMLElement>('.tool-item')
        ?.querySelector<HTMLElement>('.left-toolbar__button') ??
      null,
  )

  watch(
    () => props.magnetMode,
    (mode) => {
      if (mode !== MagnetMode.Off) lastActiveMagnetMode.value = mode
    },
    { immediate: true },
  )

  watch(
    () => props.effectiveSettings,
    (val) => {
      setCanvasProfilerEnabled(!!val?.enableCanvasProfiler)
    },
    { immediate: true },
  )

  /** 一级按钮是否高亮：高亮始终跟随 core 的 active 工具。 */
  function isEntryActive(entry: ToolbarEntry): boolean {
    if (entry.kind === 'tool') return entry.id === highlightToolId.value
    return drawingGroupTools(entry.group).some((tool) => tool.kind === highlightToolId.value)
  }

  /** 一级按钮图标：组取主工具图标，叶子取自身图标。 */
  function entryIcon(entry: ToolbarEntry): Component {
    if (entry.kind === 'tool') return entry.icon
    return DRAWING_TOOL_ICONS[primaryTool(entry.group).kind]
  }

  /** 一级按钮标题：绘图大类按 core id 查展示标题，固定工具用自身标题。 */
  function entryTitle(entry: ToolbarEntry | ActionGroupEntry): string {
    if (entry.kind === 'tool') return entry.title
    if (entry.kind === 'drawing-group') return entry.group.title
    return entry.title
  }

  /** 一级按钮点击：组激活主工具，叶子直接上报。 */
  function selectEntry(entry: ToolbarEntry): void {
    if (entry.kind === 'tool') {
      emit('selectTool', entry.id)
      return
    }
    emit('selectTool', primaryTool(entry.group).kind)
  }

  /** 打开组菜单：组与触发器一次写入，锚点由触发器位置派生。 */
  function openGroupMenu(entry: ToolbarEntry | ActionGroupEntry, event: MouseEvent): void {
    if (entry.kind === 'tool') return
    const trigger = event.currentTarget
    if (!(trigger instanceof HTMLElement)) return
    groupMenu.value = { group: entry, trigger }
  }

  /** 面板关闭与组菜单状态同源；关闭时组与触发器一起清空。 */
  function onMenuOpenChange(open: boolean): void {
    if (!open) groupMenu.value = null
  }

  /** 菜单选择凭事件里的 section 级 id 还原一级组，不依赖打开时快照。 */
  function onGroupMenuSelect(groupId: string, itemId: string): void {
    const entry = MENU_ENTRY_BY_GROUP_ID.get(groupId)
    if (!entry) return
    selectMenuChild(entry, itemId)
  }

  /** 菜单项动作：绘图只上报，磁吸写档位，删除写命令并执行。 */
  function selectMenuChild(entry: MenuGroupEntry, itemId: string): void {
    if (entry.kind === 'drawing-group') {
      const tool = drawingGroupTools(entry.group).find((item) => item.kind === itemId)
      if (tool) emit('selectTool', tool.kind)
      return
    }
    if (entry.kind === 'magnet-group') {
      const option = entry.options.find((item) => item.id === itemId)
      if (option) setMagnetMode(option.id)
      return
    }
    const command = entry.options.find((item) => item.id === itemId)
    if (!command) return
    selectedDeleteCommand.value = command.id
    runDelete(command.id)
  }

  /** 菜单分组：绘图工具与磁吸是单选项，删除是命令项。 */
  function menuGroups(entry: MenuGroupEntry): readonly DropMenuGroup[] {
    if (entry.kind === 'drawing-group') {
      const primaryKind = primaryTool(entry.group).kind
      const showSectionLabel = entry.group.sections.length > 1
      return entry.group.sections.map((section) => ({
        id: menuGroupId(entry, section.id),
        label: showSectionLabel ? section.title : '',
        items: section.tools.map(
          (tool): DropMenuItem => ({
            id: tool.kind,
            label: tool.label,
            icon: DRAWING_TOOL_ICONS[tool.kind],
            selection: 'radio',
            checked: tool.kind === primaryKind,
          }),
        ),
      }))
    }
    if (entry.kind === 'magnet-group') {
      return [
        {
          id: MAGNET_GROUP_ID,
          label: entry.title,
          items: entry.options.map(
            (option): DropMenuItem => ({
              id: option.id,
              label: option.title,
              icon: option.icon,
              selection: 'radio',
              checked: option.id === props.magnetMode,
            }),
          ),
        },
      ]
    }
    return [
      {
        id: DELETE_GROUP_ID,
        label: entry.title,
        items: entry.options.map(
          (option): DropMenuItem => ({
            id: option.id,
            label: option.title,
            icon: option.icon,
            disabled: option.id === 'drawings' ? !props.hasDrawings : !props.hasIndicators,
          }),
        ),
      },
    ]
  }

  /** 删除命令按当前图元/指标是否存在禁用。 */
  function runDelete(command: DeleteCommand): void {
    if (command === 'drawings' && props.hasDrawings) emit('clearDrawings')
    if (command === 'indicators' && props.hasIndicators) emit('clearIndicators')
  }

  /** 切换磁吸开关：关闭时再次点击恢复上次使用的吸附档位。 */
  function setMagnetMode(mode: MagnetMode): void {
    if (mode !== MagnetMode.Off) lastActiveMagnetMode.value = mode
    emit('setMagnetMode', mode)
  }

  function toggleMagnet() {
    setMagnetMode(props.magnetMode === MagnetMode.Off ? lastActiveMagnetMode.value : MagnetMode.Off)
  }

  /** 点击全局锁定按钮：按当前状态取反，切换全局绘图锁定。 */
  function toggleGlobalDrawingLock() {
    emit('setGlobalDrawingLock', !props.globalDrawingLocked)
  }
</script>

<style scoped>
  .left-toolbar {
    --tool-button-size: 28px;
    /* 边框由绘图区承担，左栏只保留表面色。 */
    background: var(--klc-color-ui-surround-background);
    box-sizing: border-box;
  }

  .left-toolbar {
    flex: 0 0 52px;
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    padding: 8px 0;
    user-select: none;
    overflow-x: hidden;
    overflow-y: auto;
    scrollbar-width: none;
    overscroll-behavior-y: contain;
  }

  .left-toolbar::-webkit-scrollbar {
    display: none;
  }

  .left-toolbar__group {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
  }

  /* 命令面板固定在工具栏底部；内容溢出时 auto margin 归零，不挤占上方工具。 */
  .left-toolbar__group--bottom {
    margin-top: auto;
  }

  .left-toolbar__divider {
    width: 18px;
    height: 1px;
    background: var(--klc-color-ui-border);
  }

  /* --- 工具按钮 --- */
  .left-toolbar__button {
    position: relative;
    z-index: 1;
    width: var(--tool-button-size);
    height: var(--tool-button-size);
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--klc-radius-xs, 4px);
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    transition: color 0.15s ease;
  }

  /* 悬停底色由滑动高亮块提供，按钮本身只提亮图标，避免两层底色叠加。 */
  .left-toolbar__button:hover,
  .left-toolbar__button:focus-visible {
    color: var(--klc-color-ui-text);
  }

  .left-toolbar__button:disabled,
  .left-toolbar__button:disabled:hover {
    border-color: transparent;
    background: transparent;
    color: var(--klc-color-ui-muted);
    opacity: 0.5;
    cursor: default;
  }

  .left-toolbar__button.active {
    /* 开启态与坐标轴 A/L 快捷按钮共用语义 Token：反相实心块，扫一眼即可确认。 */
    border-color: var(--klc-color-ui-active);
    background: var(--klc-color-ui-active);
    color: var(--klc-color-ui-on-active);
  }

  .left-toolbar__button:focus-visible {
    outline: none;
    border-color: var(--klc-color-ui-muted);
  }

  /* 开启态的焦点边框要压在同色底上仍可见，改用它的前景色。 */
  .left-toolbar__button.active:focus-visible {
    border-color: var(--klc-color-ui-on-active);
  }

  .tool-icon {
    width: 16px;
    height: 16px;
  }

  /* --- 工具组折叠触发器 --- */
  .tool-item__expand {
    position: absolute;
    left: 100%;
    top: 50%;
    transform: translateY(-50%);
    width: 10px;
    height: var(--tool-button-size);
    padding: 0;
    border: 0;
    border-radius: 2px;
    background: transparent;
    color: var(--klc-color-ui-muted);
    cursor: pointer;
    display: grid;
    place-items: center;
    opacity: 0;
  }

  .tool-item:hover .tool-item__expand,
  .tool-item:focus-within .tool-item__expand {
    opacity: 1;
  }

  .tool-item__expand-icon {
    width: 10px;
    height: 10px;
  }

  .tool-item__expand:hover,
  .tool-item__expand[aria-expanded='true'] {
    background: var(--klc-color-ui-hover);
    color: var(--klc-color-ui-text);
  }

  .tool-item__expand:focus-visible {
    outline: 1px solid var(--klc-color-ui-muted);
  }

  /* --- 工具项容器 --- */
  .tool-item {
    position: relative;
    display: flex;
    align-items: center;
  }

  /* --- GitHub 入口的自定义 tooltip 内容 --- */
  .github-tooltip {
    display: block;
    min-width: 176px;
    padding: 2px 0;
    text-align: left;
  }

  .github-tooltip__meta {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 3px 12px;
    color: color-mix(in srgb, var(--klc-color-tooltip-text) 62%, transparent);
  }

  .github-tooltip__value {
    color: var(--klc-color-tooltip-text);
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  /* 提交时间作为整行居中的说明，与 Commit 哈希保持同一视觉分组。 */
  .github-tooltip__time {
    grid-column: 1 / -1;
    color: color-mix(in srgb, var(--klc-color-tooltip-text) 62%, transparent);
    font-family: var(--klc-font-family-mono);
    font-weight: var(--klc-font-weight-mono);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  /* --- 响应式 --- */
  @media (max-width: 768px), (max-height: 640px) {
    .left-toolbar {
      --tool-button-size: 26px;
    }

    .left-toolbar {
      flex-basis: 50px;
      padding: 6px 0;
      gap: 5px;
    }

    .left-toolbar__group {
      gap: 3px;
    }

    .left-toolbar__divider {
      width: 16px;
    }
  }
</style>
