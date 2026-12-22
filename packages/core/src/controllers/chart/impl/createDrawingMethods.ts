/**
 * createDrawingMethods — ChartController 的绘图文档操作与绘图视口适配方法集。
 *
 * 从 createChartController 抽出：图元增删改查、批量操作、工具与全局锁定状态、
 * 撤销重做、会话层重绘钩子，以及绘图坐标换算与 Pane 查询。
 * 每个方法保留原有的 disposed 守卫语义，由调用方展开进 ChartController 返回对象。
 */

import { createDrawingObject } from '@363045841yyt/klinechart-plot-contracts'
import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import type { Chart } from '@/engine/chart/index.js'
import { symbolSpecIdentityKey } from '@/engine/data/symbolIdentity.js'
import { resolveCopyPlacements } from '@/engine/drawing/geometry/impl/copyPlacement.js'
import {
  CURSOR_DRAWING_TOOL_ID,
  type DrawingDuplicatePlacement,
  type DrawingInteractionController,
  type DrawingToolId,
  type DrawingWorkspaceId,
  type PersistedDrawingAnchor,
  projectFinerTimeframeSetting,
  resolveDrawingRenderAxis,
  type SnapIndicatorValue,
  type SnapLine,
} from '@/engine/drawing/index.js'
import { CANDLE_LAYER_ID } from '@/engine/renderers/rendererIds.js'
import { computed, createSignal } from '@/foundation/reactivity/index.js'
import {
  EMPTY_SETTINGS_READING,
  type SettingsPatch,
  withAxisAvailability,
} from '@/foundation/settings/index.js'
import {
  createScriptColorResolver,
  resolveThemeColors,
  type ScriptColorResolver,
} from '@/foundation/tokens/index.js'
import { ChartWorkspaceId } from '@/foundation/types/chartView.js'
import type {
  CreateDrawingInput,
  DrawingObject,
  PaneLayoutInfo,
  SettingsReading,
} from '../types.js'
import {
  buildDrawingSettingsKey,
  drawingsUseLogAxis as evaluateDrawingsUseLogAxis,
} from './drawingSettingsSource.js'

/**
 * 构造绘图相关方法集合。
 *
 * @param chart 内部 Chart 引擎实例
 * @param isDisposed 查询控制器是否已销毁
 * @returns 全部绘图文档 / 视口方法，供 ChartController 返回对象展开
 */
export function createDrawingMethods(
  chart: Chart,
  isDisposed: () => boolean,
  onSettingsPreviewSettled: () => void = () => {},
) {
  const drawingDocument = chart.drawingDocument
  const drawingCommands = chart.drawingCommands
  /** 内部剪贴板快照；只存模型，不随原图元删除而失效。 */
  const drawingClipboard = createSignal<ReadonlyArray<DrawingObject>>(Object.freeze([]))
  /** 剪贴板是否非空，供命令可用性判断；必须用读取建立依赖，peek 不会触发派生失效。 */
  const hasDrawingClipboard = computed(() => drawingClipboard().length > 0)

  /** 设置当前绘图工具，null 视为 cursor。 */
  function setDrawingTool(tool: DrawingToolId | null): void {
    if (isDisposed()) return
    chart.drawing.setTool(tool)
  }

  /** 设置当前绘图工具 id。 */
  function setDrawingToolId(toolId: DrawingToolId): void {
    if (isDisposed()) return
    chart.drawing.setTool(toolId)
  }

  /** 读取当前绘图工具 id，销毁后回退 cursor。 */
  function getDrawingToolId(): DrawingToolId {
    if (isDisposed()) return CURSOR_DRAWING_TOOL_ID
    return chart.drawing.tool.peek()
  }

  /** 读取当前工具栏快照；销毁后返回默认快照。 */
  function getDrawingToolbar() {
    return chart.drawing.toolbar.peek()
  }

  function getMagnetMode() {
    return chart.drawing.magnetMode.peek()
  }

  function isContinuousDrawing(): boolean {
    return chart.drawing.continuousDrawing.peek()
  }

  /** 磁吸与连续绘图写入 Kernel；交互会话只读同一份快照。 */
  function setMagnetMode(mode: import('../../../engine/drawing/index.js').MagnetMode): void {
    if (!isDisposed()) chart.drawing.setMagnetMode(mode)
  }

  function setContinuousDrawing(enabled: boolean): void {
    if (!isDisposed()) chart.drawing.setContinuousDrawing(enabled)
  }

  /** 设置全局绘图锁定，只冻结移动，不改写各图元自身 locked。 */
  function setGlobalDrawingLock(locked: boolean): void {
    if (isDisposed()) return
    chart.drawing.setGlobalDrawingLock(locked)
  }

  /** 读取全局绘图锁定状态，销毁后视为未锁定。 */
  function isGlobalDrawingLocked(): boolean {
    return !isDisposed() && chart.drawing.globalLock.peek()
  }

  /** 注册绘图交互会话到 Chart，使工具切换能清理会话副作用。 */
  function registerDrawingSession(session: unknown | null): void {
    if (isDisposed()) return
    chart.registerDrawingSession(session as DrawingInteractionController | null)
  }

  /** 清除所有已确认图元。 */
  function clearDrawings(): void {
    if (isDisposed()) return
    chart.drawing.clear()
  }

  /** 创建一个已确认图元。 */
  function createDrawing(input: CreateDrawingInput): DrawingObject {
    if (isDisposed()) throw new Error('Chart controller has been disposed.')
    return drawingCommands.create(input)
  }

  /** 复制与粘贴共用的视口落点解析；任一图元不可投影时整批不写入。 */
  function resolvePlacements(drawings: ReadonlyArray<DrawingObject>) {
    return resolveCopyPlacements(drawings, {
      getCoordinates,
      getViewport,
      getKWidthKGap,
      getCurrentDpr,
      getData: () => chart.getData(),
      getDrawingData,
      getLogicalIndexAtX,
      getXAtLogicalIndex,
      getDrawingTimestampAtLogicalIndex,
      getLogicalIndexAtTimestamp,
      getDrawingWorkspaceId,
      getDrawingSymbolKey,
      getDrawingPeriod,
      getDrawingFrame,
      priceToY,
      yToPrice,
      getPaneInfo,
      getPaneAtY,
      getSnapLines,
      getIndicatorValues,
      getDrawingColorResolver,
    })
  }

  /** 按文档内 id 解析当前工作区的源图元；任一缺失或跨工作区时返回空。 */
  function resolveOriginals(ids: ReadonlyArray<string>): ReadonlyArray<DrawingObject> {
    const drawings = [...new Set(ids)].map((id) => drawingDocument.getDrawing(id))
    if (drawings.some((drawing) => drawing === null)) return []
    const originals = drawings.filter((drawing): drawing is DrawingObject => drawing !== null)
    if (
      originals.some(
        (drawing) => (drawing.workspaceId ?? ChartWorkspaceId.KLine) !== getDrawingWorkspaceId(),
      )
    )
      return []
    return originals
  }

  /** 提交源快照克隆；调用方负责校验与落点解析。 */
  function duplicateFromSources(
    sources: ReadonlyArray<DrawingDuplicatePlacement>,
  ): ReadonlyArray<DrawingObject> {
    return drawingCommands.duplicate(sources)
  }

  /** 以交互层给出的显式锚点复制图元；不取消当前拖拽会话。 */
  function duplicateDrawings(
    placements: ReadonlyArray<{ id: string; anchors: ReadonlyArray<PersistedDrawingAnchor> }>,
  ): ReadonlyArray<DrawingObject> {
    if (isDisposed() || placements.length === 0) return []
    const ids = placements.map((placement) => placement.id)
    if (new Set(ids).size !== ids.length) return []
    const originals = resolveOriginals(ids)
    if (originals.length !== placements.length) return []
    return duplicateFromSources(
      originals.map((source, index) => ({ source, anchors: placements[index]!.anchors })),
    )
  }

  /** 解析当前工作区内的整组复制位置，再以一个命令提交副本。 */
  function copyDrawings(ids: ReadonlyArray<string>): ReadonlyArray<DrawingObject> {
    if (isDisposed() || ids.length === 0) return []
    const originals = resolveOriginals(ids)
    if (originals.length === 0) return []
    const placements = resolvePlacements(originals)
    if (placements.length === 0) return []
    chart.cancelDrawingSession()
    return duplicateFromSources(
      originals.map((source, index) => ({ source, anchors: placements[index]!.anchors })),
    )
  }

  /** 将所选图元写入内部剪贴板；快照保留完整配置，原图元删除后仍可粘贴。 */
  function copyDrawingsToClipboard(ids: ReadonlyArray<string>): boolean {
    if (isDisposed() || ids.length === 0) return false
    const originals = resolveOriginals(ids)
    if (originals.length === 0) return false
    drawingClipboard.set(Object.freeze(originals.map((drawing) => createDrawingObject(drawing))))
    return true
  }

  /** 从内部剪贴板粘贴；落点与克隆按钮共用同一偏移策略。 */
  function pasteDrawings(): ReadonlyArray<DrawingObject> {
    if (isDisposed()) return []
    const clipboard = drawingClipboard.peek()
    if (clipboard.length === 0) return []
    const placements = resolvePlacements(clipboard)
    if (placements.length === 0) return []
    chart.cancelDrawingSession()
    return duplicateFromSources(
      clipboard.map((source, index) => ({ source, anchors: placements[index]!.anchors })),
    )
  }

  /** 以完整模型快照更新一个已确认图元。 */
  function updateDrawing(drawing: DrawingObject): DrawingObject | null {
    if (isDisposed()) return null
    return drawingCommands.update(drawing)
  }

  /** 提交交互层拖拽后的已解析锚点。 */
  function commitDrawingDrag(
    id: string,
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
  ): DrawingObject | null {
    if (isDisposed()) return null
    return drawingCommands.commitDrag(id, anchors)
  }

  /** 原子提交一组交互层拖拽后的已解析锚点。 */
  function commitDrawingDrags(
    updates: ReadonlyArray<{ id: string; anchors: ReadonlyArray<PersistedDrawingAnchor> }>,
  ): ReadonlyArray<DrawingObject> {
    if (isDisposed()) return []
    return drawingCommands.commitDrags(updates)
  }

  /** 按 Pane ID 取当前运行时 Pane；存在性由调用方按业务上下文判定。 */
  function findPane(paneId: string) {
    return chart.getPaneRenderers().find((item) => item.getPane().id === paneId)?.getPane()
  }

  /** 解析图元的运行时 Pane 与渲染轴；缺失属于非法状态，不降级到其他轴。 */
  function requireDrawingAxis(drawing: DrawingObject) {
    const pane = findPane(drawing.paneId)
    if (!pane) {
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_STATE,
        `绘图 ${drawing.id} 所在窗格 ${drawing.paneId} 不存在`,
      )
    }
    return { pane, axisId: resolveDrawingRenderAxis(pane, drawing) }
  }

  /** 解析图元的渲染轴与当前显示范围；缺失属于非法状态，不降级到其他轴。 */
  function resolveDrawingAxisState(drawing: DrawingObject) {
    const { pane, axisId } = requireDrawingAxis(drawing)
    return { axisId, range: pane.axis(axisId).getDisplayRange() }
  }

  /**
   * 图元设置声明的派生依赖签名：只编码影响轴可用性与周期投影的事实。
   * 订阅方只在签名字符串实际变化时重读 getDrawingSettings，不自行枚举轴信号。
   */
  const drawingSettingsKey = computed(() => {
    const drawings = chart.drawing.drawings()
    const spec = chart.selection.spec()
    const period = chart.selection.period()
    const axisConfigs = chart.uiState.axisConfigs()
    chart.uiState.paneGeometry()
    chart.frameGeometry()
    return buildDrawingSettingsKey({
      drawings,
      axisConfigs,
      symbolKey: spec ? symbolSpecIdentityKey(spec) : null,
      period,
      resolveAxis: resolveDrawingAxisState,
    })
  })

  /** 读取一批图元的设置声明、当前值与混合字段。 */
  function getDrawingSettings(ids: ReadonlyArray<string>): SettingsReading {
    if (isDisposed()) return EMPTY_SETTINGS_READING
    const reading = drawingCommands.readSettings(ids)
    const spec = chart.selection.spec.peek()
    const projected =
      spec === null
        ? reading
        : projectFinerTimeframeSetting(
            reading,
            chart.getMarketData().supportedBarPeriods(spec),
            chart.selection.period.peek(),
          )
    // 轴相关的可用性只在这里判定：非对数轴禁用“仅对数轴可用”的字段，参数解析侧走同一份声明。
    return withAxisAvailability(projected, { logScale: drawingsUseLogAxis(ids) })
  }

  /** 目标图元是否全部位于实际生效的对数轴上；多选时任一非对数轴即不可用。 */
  function drawingsUseLogAxis(ids: ReadonlyArray<string>): boolean {
    const axisConfigs = chart.uiState.axisConfigs.peek()
    const drawingsById = new Map(
      drawingDocument.listDrawings().map((drawing) => [drawing.id, drawing]),
    )
    return evaluateDrawingsUseLogAxis(
      ids,
      drawingsById,
      axisConfigs,
      resolveDrawingAxisState,
    )
  }

  /** 原子应用一份设置 patch；UI 不再直接拼整快照。 */
  function applyDrawingSettings(
    ids: ReadonlyArray<string>,
    patch: SettingsPatch,
  ): ReadonlyArray<DrawingObject> {
    if (isDisposed()) return []
    return drawingCommands.applySettings(ids, patch)
  }

  /** 开始图元设置预览；预览期间实时写文档但不记历史。 */
  function beginDrawingSettingsPreview(): void {
    if (isDisposed()) return
    drawingCommands.beginSettingsPreview()
  }

  /** 预览期间实时应用设置 patch。 */
  function previewDrawingSettings(
    ids: ReadonlyArray<string>,
    patch: SettingsPatch,
  ): ReadonlyArray<DrawingObject> {
    if (isDisposed()) return []
    return drawingCommands.previewSettings(ids, patch)
  }

  /** 提交预览：全部改动合并为一步历史，并触发一次自动保存。 */
  function commitDrawingSettingsPreview(): void {
    if (isDisposed()) return
    drawingCommands.commitSettingsPreview()
    onSettingsPreviewSettled()
  }

  /** 取消预览：恢复打开前快照，并触发一次自动保存。 */
  function cancelDrawingSettingsPreview(): void {
    if (isDisposed()) return
    drawingCommands.cancelSettingsPreview()
    onSettingsPreviewSettled()
  }

  /** 当前是否处于图元设置预览事务。 */
  function isDrawingSettingsPreviewing(): boolean {
    return !isDisposed() && drawingCommands.isSettingsPreviewing()
  }

  /** 移除一个已确认图元。 */
  function removeDrawing(drawingId: string): boolean {
    if (isDisposed()) return false
    return drawingCommands.remove(drawingId)
  }

  /** 原子移除一批图元。 */
  function removeBatch(ids: ReadonlyArray<string>): boolean {
    if (isDisposed()) return false
    return drawingCommands.removeBatch(ids)
  }

  /** 外部权威文档同步：替换全部图元并重设撤回历史基线。 */
  function replaceDrawings(drawings: ReadonlyArray<DrawingObject>): void {
    if (isDisposed()) return
    chart.drawing.setDrawings(drawings)
  }

  /** 用户导入，作为一条可撤回的文档替换事务。 */
  function importDrawings(drawings: ReadonlyArray<DrawingObject>): void {
    if (isDisposed()) return
    chart.cancelDrawingSession()
    drawingCommands.importDrawings(drawings)
  }

  /** 撤回上一步绘图文档操作。 */
  function undoDrawing(): boolean {
    return !isDisposed() && chart.undoDrawing()
  }

  /** 重做上一步被撤回的绘图文档操作。 */
  function redoDrawing(): boolean {
    return !isDisposed() && chart.redoDrawing()
  }

  // ---- DrawingChartAdapter methods ----

  /** 对外暴露绘制和交互共同使用的当前帧坐标 Interface。 */
  function getCoordinates(paneId: string, axisId?: string) {
    return isDisposed() ? null : chart.getCoordinates(paneId, axisId)
  }

  /** 时间坐标来自行情对象当前绑定，初始 Pane 名称不参与寻址。 */
  function getSeriesCoordinates() {
    if (isDisposed()) return null
    const binding = chart.axes.bindingFor(CANDLE_LAYER_ID)
    return getCoordinates(binding.paneId, binding.axisId)
  }

  /** 读取全部图元列表（plugin 级 DrawingObject），不做标的作用域过滤。 */
  function getFullDrawings(): ReadonlyArray<DrawingObject> {
    if (isDisposed()) return []
    return drawingDocument.listDrawings()
  }

  /** 请求一次重绘。 */
  function requestDraw(): void {
    if (isDisposed()) return
    chart.scheduleDraw()
  }

  /** 图元拖拽开始：冻结绘图悬停目标，拖拽期间光标不再被实时命中改写。 */
  function freezeHoverTarget(): void {
    if (isDisposed()) return
    chart.freezeDrawingHover()
  }

  /** 图元拖拽结束：解冻绘图悬停目标，恢复实时命中。 */
  function unfreezeHoverTarget(): void {
    if (isDisposed()) return
    chart.unfreezeDrawingHover()
  }

  /** 设置当前选中图元集合。 */
  function setSelectedDrawingIds(ids: ReadonlyArray<string>): void {
    if (isDisposed()) return
    chart.drawing.setSelectedIds(ids)
  }

  /** 读取当前选中图元集合。 */
  function getSelectedDrawingIds(): ReadonlyArray<string> {
    if (isDisposed()) return []
    return chart.drawing.selectedIds.peek()
  }

  /** 读取当前视口（图表未就绪时为 null）。 */
  function getViewport(): { scrollLeft: number; plotWidth: number; plotHeight: number } | null {
    if (isDisposed()) return null
    const vp = chart.getViewport()
    return vp
  }

  /** 读取解析后的图表选项；没有有效投影时为 null。 */
  function getKWidthKGap(): { kWidth: number; kGap: number } | null {
    if (isDisposed()) return null
    const view = chart.kernel.viewport.readonly.viewSnapshot.peek()
    return view ? { kWidth: view.kWidth, kGap: view.kGap } : null
  }

  /** 读取设备像素比；不可测量时为 null。 */
  function getCurrentDpr(): number | null {
    if (isDisposed()) return null
    return chart.getCurrentDpr()
  }

  /** screen-x → 逻辑 bar 索引。 */
  function getLogicalIndexAtX(mouseX: number): number | null {
    return getSeriesCoordinates()?.xToSlot(mouseX) ?? null
  }

  /** 逻辑 bar 索引 → 当前帧 screen x。 */
  function getXAtLogicalIndex(index: number): number | null {
    return getSeriesCoordinates()?.logicalToX(index) ?? null
  }

  /** 逻辑索引 → 时间戳（ms）。 */
  function getTimestampAtLogicalIndex(index: number): number | null {
    if (isDisposed()) return null
    return getSeriesCoordinates()?.logicalToTime(index) ?? null
  }

  /** 当前绘制数据点，仅用于绘图坐标解析。 */
  function getDrawingData(): ReadonlyArray<{ timestamp: number }> {
    if (isDisposed()) return []
    return chart.drawing.getData()
  }

  /** 逻辑索引 → 当前绘制数据点的时间戳（ms）。 */
  function getDrawingTimestampAtLogicalIndex(index: number): number | null {
    return getSeriesCoordinates()?.slotToTime(index) ?? null
  }

  /** unix 时间戳（ms）→ 当前逻辑索引。 */
  function getLogicalIndexAtTimestamp(timestamp: number): number | null {
    if (isDisposed()) return null
    return getSeriesCoordinates()?.timeToLogical(timestamp) ?? null
  }

  /** 读取当前绘图所属的数据工作区。 */
  function getDrawingWorkspaceId(): DrawingWorkspaceId {
    if (isDisposed()) return ChartWorkspaceId.KLine
    return chart.drawing.getWorkspaceId()
  }

  /** 读取当前绘图所属的标的身份。 */
  function getDrawingSymbolKey(): string | undefined {
    if (isDisposed()) return undefined
    return chart.drawing.getSymbolKey()
  }

  /** 读取当前绘图所属的数据周期。 */
  function getDrawingPeriod(): string {
    if (isDisposed()) return ''
    return chart.drawing.getPeriod()
  }

  /** 当前帧的绘图输入快照；与帧投影共用锚点解析、投影构造与文字度量。 */
  function getDrawingFrame(
    paneId: string,
  ): import('../../../engine/drawing/index.js').DrawingFrame | null {
    return isDisposed() ? null : chart.getDrawingFrame(paneId)
  }

  /** 当前主题与涨跌约定下的颜色解析器；与帧投影使用同一份 resolveThemeColors。 */
  function getDrawingColorResolver(): ScriptColorResolver {
    const settings = chart.kernel.settings.readonly.settings.peek()
    return createScriptColorResolver(
      resolveThemeColors(
        chart.theme.effective.peek(),
        settings.isAsiaMarket,
        settings.colorPresetSettings,
      ),
    )
  }

  /** 指定 Pane 内 price → Y。 */
  function priceToY(paneId: string, price: number): number {
    return getCoordinates(paneId)?.priceToY(price) ?? Number.NaN
  }

  /** 指定 Pane 内 Y → price。 */
  function yToPrice(paneId: string, y: number): number {
    return getCoordinates(paneId)?.yToPrice(y) ?? Number.NaN
  }

  /** 由窗格主轴生成绘图视口落点；没有主轴时不可用。 */
  function paneLayoutInfo(pane: {
    readonly id: string
    readonly top: number
    readonly height: number
    readonly primaryAxisId: string | null
    axis(axisId: string): { isLogScale(): boolean }
  }): PaneLayoutInfo | undefined {
    const axisId = pane.primaryAxisId
    if (axisId === null) return undefined
    return {
      paneId: pane.id,
      top: pane.top,
      height: pane.height,
      isLogAxis: pane.axis(axisId).isLogScale(),
    }
  }

  /** 按 Pane ID 读取只读 Pane 元数据。 */
  function getPaneInfo(paneId: string): PaneLayoutInfo | undefined {
    if (isDisposed()) return undefined
    const pane = findPane(paneId)
    return pane === undefined ? undefined : paneLayoutInfo(pane)
  }

  /** 根据图表局部 Y 坐标查找所属 Pane。 */
  function getPaneAtY(y: number): PaneLayoutInfo | undefined {
    if (isDisposed()) return undefined
    const pane = chart
      .getPaneRenderers()
      .find((item) => y >= item.getPane().top && y < item.getPane().top + item.getPane().height)
      ?.getPane()
    return pane === undefined ? undefined : paneLayoutInfo(pane)
  }

  /** 当前 Pane 已提交层的图元线段，供磁吸候选；拖拽中的图元由调用方按 id 排除。 */
  function getSnapLines(paneId: string): ReadonlyArray<SnapLine> {
    if (isDisposed()) return []
    return chart.getSnapLines(paneId)
  }

  /** 指定逻辑下标处该 Pane 的指标值，供磁吸候选。 */
  function getIndicatorValues(paneId: string, barIndex: number): ReadonlyArray<SnapIndicatorValue> {
    if (isDisposed()) return []
    return chart.getIndicatorSnapValues(paneId, barIndex)
  }

  return {
    getCoordinates,
    setDrawingTool,
    setDrawingToolId,
    getDrawingToolId,
    getDrawingToolbar,
    getMagnetMode,
    isContinuousDrawing,
    setMagnetMode,
    setContinuousDrawing,
    setGlobalDrawingLock,
    isGlobalDrawingLocked,
    registerDrawingSession,
    clearDrawings,
    createDrawing,
    copyDrawings,
    copyDrawingsToClipboard,
    pasteDrawings,
    duplicateDrawings,
    hasDrawingClipboard,
    updateDrawing,
    commitDrawingDrag,
    commitDrawingDrags,
    drawingSettingsKey,
    getDrawingSettings,
    applyDrawingSettings,
    beginDrawingSettingsPreview,
    previewDrawingSettings,
    commitDrawingSettingsPreview,
    cancelDrawingSettingsPreview,
    isDrawingSettingsPreviewing,
    removeDrawing,
    removeBatch,
    replaceDrawings,
    importDrawings,
    undoDrawing,
    redoDrawing,
    getFullDrawings,
    requestDraw,
    freezeHoverTarget,
    unfreezeHoverTarget,
    setSelectedDrawingIds,
    getSelectedDrawingIds,
    getViewport,
    getKWidthKGap,
    getCurrentDpr,
    getLogicalIndexAtX,
    getXAtLogicalIndex,
    getTimestampAtLogicalIndex,
    getDrawingData,
    getDrawingTimestampAtLogicalIndex,
    getLogicalIndexAtTimestamp,
    getDrawingWorkspaceId,
    getDrawingSymbolKey,
    getDrawingPeriod,
    getDrawingFrame,
    getDrawingColorResolver,
    priceToY,
    yToPrice,
    getPaneInfo,
    getPaneAtY,
    getSnapLines,
    getIndicatorValues,
  }
}
