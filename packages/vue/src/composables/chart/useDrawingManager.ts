/**
 * 绘图交互状态：选中图元、工具切换与会话创建。
 *
 * 工具栏耐久状态（工具、磁吸、连续绘图、全局锁）只存在于 Kernel；
 * 这里只暴露只读投影和命令入口，不保存第二份副本。
 */
import {
  type ChartController,
  DrawingInteractionController,
  type DrawingLabelPosition,
  type DrawingLabelTarget,
  type DrawingObject,
  type DrawingStyle,
  type DrawingStyleKey,
  type DrawingToolId,
  type MagnetMode,
} from '@363045841yyt/klinechart-core/controllers'
import { drawingSettingsSchemaFor } from '@363045841yyt/klinechart-core/engine/drawing'
import { computed, type Ref, shallowRef } from 'vue'
import { useControllerSignal } from './useControllerSignal.js'

export function useDrawingManager(ctrl: Ref<ChartController | null>) {
  const drawingController = shallowRef<DrawingInteractionController | null>(null)
  const magnetMode = useControllerSignal<MagnetMode>(
    ctrl,
    (chart) => chart.magnetMode,
    () => 'off',
  )
  const continuousDrawing = useControllerSignal(
    ctrl,
    (chart) => chart.continuousDrawing,
    () => false,
  )
  const selectedDrawingIds = useControllerSignal<ReadonlyArray<string>>(
    ctrl,
    (chart) => chart.selectedDrawingIds,
    () => [],
  )
  const drawings = useControllerSignal<ReadonlyArray<DrawingObject>>(
    ctrl,
    (chart) => chart.drawings,
    () => [],
  )
  const selectedDrawings = computed(() => {
    const selectedIds = new Set(selectedDrawingIds.value)
    return drawings.value.filter((drawing) => selectedIds.has(drawing.id))
  })
  /** 快捷栏只展示 schema 中声明为样式的字段；多选取交集。 */
  const selectedDrawingStyleKeys = computed<ReadonlyArray<DrawingStyleKey>>(() =>
    drawingSettingsSchemaFor(selectedDrawings.value).fields.flatMap((field) =>
      field.path.startsWith('style.') ? [field.path.slice('style.'.length) as DrawingStyleKey] : [],
    ),
  )
  const globalDrawingLock = useControllerSignal(
    ctrl,
    (chart) => chart.globalDrawingLock,
    () => false,
  )

  /** 工具切换只走 Chart 单写路径：kernel 写工具，会话清理副作用。 */
  function handleSelectTool(toolId: DrawingToolId) {
    ctrl.value?.setDrawingToolId(toolId)
  }

  function setMagnetMode(mode: MagnetMode) {
    ctrl.value?.setMagnetMode(mode)
  }

  function setContinuousDrawing(enabled: boolean) {
    ctrl.value?.setContinuousDrawing(enabled)
  }

  function onUpdateDrawingStyle(style: Partial<DrawingStyle>) {
    const ids = selectedDrawingIds.value
    if (ids.length === 0) return
    const patch: Record<string, unknown> = {}
    for (const [key, value] of Object.entries(style)) patch[`style.${key}`] = value
    ctrl.value?.applyDrawingSettings(ids, patch)
  }

  /** 文本写入同样走设置 patch；完整标签映射一次提交。 */
  function updateDrawingLabel(
    drawingId: string,
    target: DrawingLabelTarget,
    label: string,
    position: DrawingLabelPosition,
  ) {
    const drawing = drawings.value.find((item) => item.id === drawingId)
    if (!drawing) return
    const labels = { ...drawing.labels }
    if (label.trim() === '') delete labels[target]
    else labels[target] = { text: label, position }
    ctrl.value?.applyDrawingSettings([drawingId], { labels })
  }

  function onDeleteDrawing() {
    const ids = selectedDrawingIds.value
    if (ids.length === 0) return
    ctrl.value?.removeBatch(ids)
  }

  /** 复制当前选择到内部剪贴板；不生成副本。 */
  function onCopyDrawings() {
    ctrl.value?.copyDrawingsToClipboard(selectedDrawingIds.value)
  }

  /** 克隆当前选择：立即生成偏移副本，位置与选中状态由 Core 原子处理。 */
  function onCloneDrawings() {
    ctrl.value?.copyDrawings(selectedDrawingIds.value)
  }

  /** 批量写入选中图元的锁定状态。 */
  function onToggleDrawingLock(locked: boolean) {
    const ids = selectedDrawingIds.value
    if (ids.length === 0) return
    ctrl.value?.applyDrawingSettings(ids, { locked })
  }

  /** 隐藏选中图元；Core 同步移除其选中状态。 */
  function onHideSelectedDrawings() {
    const ids = selectedDrawingIds.value.filter((id) =>
      drawings.value.some((drawing) => drawing.id === id && drawing.visible),
    )
    if (ids.length > 0) ctrl.value?.applyDrawingSettings(ids, { visible: false })
  }

  /** 一次事务设置整张图表的图元可见性。 */
  function onSetAllDrawingsVisible(visible: boolean) {
    const ids = drawings.value
      .filter((drawing) => drawing.visible !== visible)
      .map((drawing) => drawing.id)
    if (ids.length > 0) ctrl.value?.applyDrawingSettings(ids, { visible })
  }

  /** 切换全局绘图锁定；只冻结移动，不改写各图元自身 locked。 */
  function onSetGlobalDrawingLock(locked: boolean) {
    ctrl.value?.setGlobalDrawingLock(locked)
  }

  /** 会话只读 Kernel 快照；创建时不写默认值，避免覆盖恢复结果。 */
  function setupDrawing(chartCtrl: ChartController): void {
    drawingController.value = new DrawingInteractionController(chartCtrl)
    chartCtrl.registerDrawingSession(drawingController.value)
  }

  return {
    drawingController,
    magnetMode,
    setMagnetMode,
    continuousDrawing,
    setContinuousDrawing,
    selectedDrawingIds,
    selectedDrawings,
    selectedDrawingStyleKeys,
    drawings,
    globalDrawingLock,
    handleSelectTool,
    onUpdateDrawingStyle,
    updateDrawingLabel,
    onDeleteDrawing,
    onCopyDrawings,
    onCloneDrawings,
    onToggleDrawingLock,
    onHideSelectedDrawings,
    onSetAllDrawingsVisible,
    onSetGlobalDrawingLock,
    setupDrawing,
  }
}
