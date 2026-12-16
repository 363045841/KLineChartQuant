/** 绘图文档领域服务：为用户交互与 Agent 提供统一的已确认图元 CRUD。 */

import type { DrawingObjectInput, PriceActionOrigin } from '@363045841yyt/klinechart-plot-contracts'
import { applyDrawingPatch, createDrawingObjectApi } from '@363045841yyt/klinechart-plot-contracts'
import { DRAWING_ERROR_CODES, GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import { batch } from '@/foundation/reactivity/signal.js'
import type { SettingsPatch, SettingsReading } from '@/foundation/settings/index.js'

import { generateUUID } from '@/foundation/utils/uuid.js'
import type { DrawingDocumentSnapshot } from '../../history/types.js'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay.js'
import { capturePriceActionOrigin, isPriceActionKind } from '../../shape/priceActionOrigin.js'
import { requireDrawingType } from '../../shape/registry.js'
import type { AnchorStorage } from '../../shape/types.js'
import type { DrawingKind, DrawingObject, PersistedDrawingAnchor } from '../../types.js'
import type {
  CreateDrawingInput,
  DrawingAnchorCommandInput,
  DrawingDocumentDependencies,
  DrawingDuplicatePlacement,
  UpdateDrawingPatch,
} from '../types.js'
import { isAnchorStorageValid } from './anchorValidation.js'
import { areAnchorsIdentical, isDrawingLocked, isDrawingMovementLocked } from './drawingAccess.js'
import { normalizeCurrentDrawing, normalizeImportedDrawing } from './drawingNormalization.js'
import { belongsToDrawingSymbol, bindDrawingSymbol } from './drawingScope.js'
import {
  applyDrawingSettings,
  drawingSettingsSchemaFor,
  readDrawingSettings,
} from './drawingSettings.js'
import { materializeDrawingAnchors } from './materializeAnchors.js'

/** 已确认图元的唯一 CRUD 入口。 */
/** 水平线锚点只保存价格。 */
function resolveHorizontalAnchor(input: DrawingAnchorCommandInput): PersistedDrawingAnchor {
  return {
    id: `anchor-${generateUUID()}`,
    type: 'horizontal',
    price: requireAnchorPrice(input.price),
  }
}

/** 校验锚点价格为有限数；缺失与非有限值都按同一种领域错误处理。 */
function requireAnchorPrice(price: number | undefined): number {
  if (price !== undefined && Number.isFinite(price)) return price
  throw new KLineChartError(
    DRAWING_ERROR_CODES.INVALID_ANCHOR,
    'Drawing anchor price must be a finite number.',
    { details: price === undefined ? {} : { price } },
  )
}

export class DrawingDocument {
  private readonly objects: ReturnType<typeof createDrawingObjectApi>

  /** 将公共图形服务绑定到 Kernel 仓库；用户选择和历史策略不进入公共图形层。 */
  constructor(private readonly dependencies: DrawingDocumentDependencies) {
    const state = dependencies.drawingState
    this.objects = createDrawingObjectApi({
      list: () => state.readonly.drawings.peek(),
      replace: (drawings) => {
        state.actions.commitDocument(drawings, state.readonly.selectedDrawingIds.peek())
      },
      /** 追加与回收合并成一次文档快照提交，避免创建和选择之间出现中间状态。 */
      append: (drawings, removeIds) => {
        const removed = new Set(removeIds)
        const current = state.readonly.drawings.peek().filter((drawing) => !removed.has(drawing.id))
        state.actions.commitDocument(
          [...current, ...drawings],
          state.readonly.selectedDrawingIds.peek(),
        )
      },
      nextId: () => `drawing-${generateUUID()}`,
      /** 用户文档没有外部回滚；引用表无需重建。 */
      epoch: () => 0,
    })
  }

  /** 用户创建事务同时选择新图元；导入和历史恢复不隐式改变选择。 */
  private createAndSelect(inputs: readonly DrawingObjectInput[]): readonly DrawingObject[] {
    return batch(() => {
      const drawings = this.objects.createMany(inputs)
      this.dependencies.drawingState.actions.setSelectedDrawingIds(
        drawings.map((drawing) => drawing.id),
      )
      return drawings
    })
  }

  snapshot(): DrawingDocumentSnapshot {
    return {
      drawings: this.listDrawings(),
      selectedIds: this.dependencies.drawingState.readonly.selectedDrawingIds.peek(),
    }
  }

  onDrawingsChanged(listener: () => void): () => void {
    return this.dependencies.drawingState.readonly.drawings.subscribe(listener)
  }

  /** 只供历史回放使用；不重新解析锚点，也不重新应用锁定策略。 */
  restoreSnapshot(
    drawings: ReadonlyArray<DrawingObject>,
    selectedIds: ReadonlyArray<string>,
  ): void {
    this.dependencies.drawingState.actions.commitDocument(drawings, selectedIds)
  }

  /** 返回当前已确认图元快照。 */
  listDrawings(): ReadonlyArray<DrawingObject> {
    return this.dependencies.drawingState.readonly.drawings.peek()
  }

  /** 派生当前标的的对象列表；原始文档仍完整保存在同一个 Kernel 状态。 */
  listCurrentDrawings(): ReadonlyArray<DrawingObject> {
    return this.listDrawings().filter((drawing) =>
      belongsToDrawingSymbol(drawing, this.dependencies.getSymbolKey()),
    )
  }

  /** 按 id 查询已确认图元。 */
  getDrawing(id: string): DrawingObject | null {
    const drawing = this.objects.get(id)
    return drawing && belongsToDrawingSymbol(drawing, this.dependencies.getSymbolKey())
      ? drawing
      : null
  }

  /** 创建、校验并提交一个已确认图元，同时将其设为唯一选中。 */
  createDrawing(input: CreateDrawingInput): DrawingObject {
    if (!this.dependencies.hasPaneId(input.paneId)) {
      throw new KLineChartError(
        DRAWING_ERROR_CODES.UNKNOWN_PANE,
        `Unknown drawing pane '${input.paneId}'.`,
        { details: { paneId: input.paneId } },
      )
    }
    const anchors = this.resolveAnchors(input.kind, input.anchors)
    const normalized = normalizeCurrentDrawing({
        id: `drawing-${generateUUID()}`,
        kind: input.kind,
        paneId: input.paneId,
        workspaceId: this.dependencies.getWorkspaceId(),
        symbolKey: this.dependencies.getSymbolKey(),
        visible: input.visible ?? true,
        ...(input.locked === undefined ? {} : { locked: input.locked }),
        ...(input.zIndex === undefined ? {} : { zIndex: input.zIndex }),
        ...(input.timeframeVisibility === undefined
          ? {}
          : { timeframeVisibility: input.timeframeVisibility }),
        anchors,
        params: input.params ?? {},
        labels: input.labels,
        ...(input.text === undefined ? {} : { text: input.text }),
        style: { ...input.style },
      })
    return this.createAndSelect([this.withCapturedOrigin(normalized)])[0]!
  }

  /** 克隆整组图元的唯一实现；源快照可以已不在文档中，供复制、粘贴与拖拽复制共用。 */
  duplicateDrawings(
    placements: ReadonlyArray<DrawingDuplicatePlacement>,
  ): ReadonlyArray<DrawingObject> {
    if (placements.length === 0) return Object.freeze([])
    if (new Set(placements.map((placement) => placement.source.id)).size !== placements.length)
      return Object.freeze([])
    const copies: DrawingObject[] = []
    for (const { source, anchors } of placements) {
      if (!this.dependencies.hasPaneId(source.paneId)) return Object.freeze([])
      if (!this.hasValidAnchors(source, anchors)) return Object.freeze([])
      const copy = this.objects.clone(source)
      copies.push(this.withCapturedOrigin({
        ...copy,
        visible: true,
        locked: false,
        workspaceId: this.dependencies.getWorkspaceId(),
        symbolKey: this.dependencies.getSymbolKey(),
        anchors: anchors.map((anchor, anchorIndex) => ({
          ...anchor,
          id: copy.anchors[anchorIndex]!.id,
        })),
      }))
    }
    return this.createAndSelect(copies)
  }

  /** 以完整模型快照替换一个已确认图元；移动被锁时仅在锚点未变时接受。 */
  updateDrawing(drawing: DrawingObject): DrawingObject | null {
    const current = this.getDrawing(drawing.id)
    if (!current) return null
    const globalLocked = this.dependencies.drawingState.readonly.globalDrawingLock.peek()
    if (
      isDrawingMovementLocked(current, globalLocked) &&
      !areAnchorsIdentical(current.anchors, drawing.anchors)
    )
      return null
    return this.writeDrawing(drawing, current)
  }

  /** 将外部声明式 patch 转换为完整模型快照后提交；移动被锁时只拒绝锚点 patch。 */
  updateDrawingFromInput(id: string, patch: UpdateDrawingPatch): DrawingObject | null {
    const current = this.getDrawing(id)
    if (!current) return null
    const globalLocked = this.dependencies.drawingState.readonly.globalDrawingLock.peek()
    if (isDrawingMovementLocked(current, globalLocked) && patch.anchors !== undefined) return null
    const anchors =
      patch.anchors === undefined ? undefined : this.resolveAnchorsForUpdate(id, patch.anchors)
    return this.writeDrawing(applyDrawingPatch(current, { ...patch, anchors }), current)
  }

  /** 捕获当前锚点对应的来源快照；锚点附近无缺口或当前没有可用 K 线时返回 undefined。 */
  private captureOrigin(drawing: DrawingObject): PriceActionOrigin | undefined {
    if (!isPriceActionKind(drawing.kind)) return undefined
    const anchor = drawing.anchors[0]
    if (!anchor || anchor.type === 'horizontal' || anchor.type === 'vertical') return undefined
    const rawTime = anchor.time
    if (rawTime === undefined) return undefined
    const anchorTime = typeof rawTime === 'string' ? Date.parse(rawTime) : rawTime
    if (!Number.isFinite(anchorTime)) return undefined
    return capturePriceActionOrigin({
      kind: drawing.kind,
      period: this.dependencies.getCurrentPeriod(),
      bars: this.dependencies.getCurrentSeries(),
      anchorTime,
      params: drawing.params,
    }) ?? undefined
  }

  /** 去掉不再成立的来源快照；无快照的旧图元继续走当前周期重算回退。 */
  private withoutOrigin(drawing: DrawingObject): DrawingObject {
    const { priceActionOrigin: _stale, ...rest } = drawing
    return rest
  }

  /** 创建或重新定位后按当前显示周期与序列重新捕获来源快照。 */
  private withCapturedOrigin(drawing: DrawingObject): DrawingObject {
    if (!isPriceActionKind(drawing.kind)) return drawing
    const origin = this.captureOrigin(drawing)
    return origin === undefined ? this.withoutOrigin(drawing) : { ...drawing, priceActionOrigin: origin }
  }

  /**
   * 更新已有图元时解析来源快照。
   *
   * 锚点未变时保留来源快照（样式、可见性、延伸、range 或 side 的改动不重算）；
   * 锚点变化时按当前显示周期重新捕获，捕获不到则去掉旧快照回退旧行为。
   */
  private resolveOriginForUpdate(next: DrawingObject, previous: DrawingObject): DrawingObject {
    if (!isPriceActionKind(next.kind)) return next
    if (areAnchorsIdentical(previous.anchors, next.anchors)) {
      const origin = next.priceActionOrigin ?? previous.priceActionOrigin
      return origin === undefined ? this.withoutOrigin(next) : { ...next, priceActionOrigin: origin }
    }
    return this.withCapturedOrigin(next)
  }

  /** 无策略的原子快照写入，仅校验 id/kind/pane 匹配；参数与标签统一归一化。 */
  private writeDrawing(drawing: DrawingObject, previous: DrawingObject): DrawingObject | null {
    const normalized = normalizeCurrentDrawing(drawing)
    return this.objects.update(this.resolveOriginForUpdate(normalized, previous))
  }

  /** 提交交互层已解析的拖拽锚点，不再转换为外部声明式输入。 */
  commitDrawingDrag(
    id: string,
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
  ): DrawingObject | null {
    return this.commitDrawingDrags([{ id, anchors }])[0] ?? null
  }

  /** 原子提交一组交互层拖拽后的已解析锚点。 */
  commitDrawingDrags(
    updates: ReadonlyArray<{ id: string; anchors: ReadonlyArray<PersistedDrawingAnchor> }>,
  ): ReadonlyArray<DrawingObject> {
    const ids = updates.map((update) => update.id)
    if (ids.length === 0 || new Set(ids).size !== ids.length) return Object.freeze([])
    const drawings = this.getDrawingsByIds(ids)
    if (drawings.length !== updates.length) return Object.freeze([])
    // 移动被锁的图元不可拖拽（自身锁定或全局锁）。
    const globalLocked = this.dependencies.drawingState.readonly.globalDrawingLock.peek()
    if (drawings.some((drawing) => isDrawingMovementLocked(drawing, globalLocked)))
      return Object.freeze([])

    const updatedById = new Map<string, DrawingObject>()
    for (const update of updates) {
      const drawing = drawings.find((item) => item.id === update.id)
      if (!drawing || !this.hasValidAnchors(drawing, update.anchors)) return Object.freeze([])
      updatedById.set(
        drawing.id,
        this.resolveOriginForUpdate({ ...drawing, anchors: [...update.anchors] }, drawing),
      )
    }

    return this.objects.updateMany(ids.map((id) => updatedById.get(id)!))
  }

  /** 校验交互层提交的全部锚点是否符合图元的坐标语义。 */
  private hasValidAnchors(
    drawing: DrawingObject,
    anchors: ReadonlyArray<PersistedDrawingAnchor>,
  ): boolean {
    const slots = requireDrawingType(drawing.kind).anchorSpec().slots
    if (anchors.length !== slots.length) return false
    return anchors.every((anchor, index) => isAnchorStorageValid(anchor, slots[index]!.storage))
  }

  /** 读取一批图元的设置声明、当前值与混合字段。 */
  readSettings(ids: ReadonlyArray<string>): SettingsReading {
    return readDrawingSettings(this.getDrawingsByIds(ids))
  }

  /** 原子应用一份设置 patch；路径必须属于这批图元共有的设置声明。 */
  applySettings(ids: ReadonlyArray<string>, patch: SettingsPatch): ReadonlyArray<DrawingObject> {
    const drawings = this.getDrawingsByIds(ids)
    if (drawings.length === 0) return Object.freeze([])
    const allowed = new Set(drawingSettingsSchemaFor(drawings).fields.map((field) => field.path))
    const unknown = Object.keys(patch).find((path) => !allowed.has(path))
    if (unknown !== undefined) {
      throw new KLineChartError(
        GENERIC_ERROR_CODES.INVALID_PARAM,
        `Setting '${unknown}' is not available for this selection.`,
        { details: { path: unknown } },
      )
    }
    if (Object.hasOwn(patch, 'anchors')) {
      const globalLocked = this.dependencies.drawingState.readonly.globalDrawingLock.peek()
      if (drawings.some((drawing) => isDrawingMovementLocked(drawing, globalLocked))) return Object.freeze([])
    }
    return this.objects.updateMany(
      drawings.map((drawing) =>
        this.resolveOriginForUpdate(applyDrawingSettings(drawing, patch), drawing),
      ),
    )
  }

  /**
   * 按给定完整顺序重写同一 Pane 内用户图元的 zIndex。
   *
   * 排序决策不在这里：调用方已经算好顺序；本方法只校验集合一致并整批写入。
   * 指标图元不参与用户排序；顺序未变化时不提交。
   *
   * @param paneId 目标 Pane
   * @param orderedIds 该 Pane 内用户图元的完整顺序，自底层起
   * @returns 顺序合法并已提交（或本来就是这个顺序）时为 true
   */
  reorderDrawings(paneId: string, orderedIds: ReadonlyArray<string>): boolean {
    const paneDrawings = this.listCurrentDrawings().filter(
      (drawing) => drawing.paneId === paneId && drawing.ownerId === undefined,
    )
    if (paneDrawings.length !== orderedIds.length) return false
    const byId = new Map(paneDrawings.map((drawing) => [drawing.id, drawing]))
    if (orderedIds.some((id) => !byId.has(id))) return false
    const next: DrawingObject[] = []
    for (const [index, id] of orderedIds.entries()) {
      const drawing = byId.get(id)
      if (!drawing) return false
      next.push({ ...drawing, zIndex: index })
    }
    if (
      paneDrawings.every(
        (drawing, index) => drawing.id === orderedIds[index] && drawing.zIndex === index,
      )
    )
      return true
    return this.objects.updateMany(next).length > 0
  }

  /** 移除指定图元；锁定图元不可移除。 */
  removeDrawing(id: string): boolean {
    const drawing = this.getDrawing(id)
    if (!drawing || isDrawingLocked(drawing)) return false
    return this.objects.delete(id)
  }

  /** 原子移除一批图元；锁定图元保留，其余照常移除。 */
  removeBatch(ids: ReadonlyArray<string>): boolean {
    const targets = this.getDrawingsByIds(ids).filter((drawing) => !isDrawingLocked(drawing))
    if (targets.length === 0) return false
    return this.objects.deleteMany(targets.map((drawing) => drawing.id))
  }

  /** 清除所有已确认图元。 */
  clearDrawings(): void {
    this.objects.deleteMany(this.listCurrentDrawings().map((drawing) => drawing.id))
  }

  /** 原子替换整份文档；旧数据的输入锚点在此补齐。调用方决定记录历史或重设基线。 */
  replaceDrawings(drawings: ReadonlyArray<DrawingObject>): void {
    const committed = drawings.filter((drawing) => drawing.id !== PREVIEW_ID)
    this.objects.replaceAll(
      committed.map((drawing) =>
        normalizeImportedDrawing(bindDrawingSymbol(drawing, this.dependencies.getSymbolKey())),
      ),
    )
  }

  /** 校验输入锚点数量，解析坐标并补齐该图元的全部持久化锚点。 */
  private resolveAnchors(
    kind: DrawingKind,
    inputs: ReadonlyArray<DrawingAnchorCommandInput>,
  ): PersistedDrawingAnchor[] {
    const spec = requireDrawingType(kind).anchorSpec()
    const required = spec.inputs.length
    if (inputs.length !== required) {
      throw new KLineChartError(
        DRAWING_ERROR_CODES.INVALID_ANCHOR_COUNT,
        `Drawing kind '${kind}' requires exactly ${required} anchors.`,
        { details: { kind, expected: required, actual: inputs.length } },
      )
    }
    return materializeDrawingAnchors(
      kind,
      inputs.map((input, index) => this.resolveAnchor(spec.inputs[index]!.storage, input)),
      () => `anchor-${generateUUID()}`,
    )
  }

  /** 解析单个声明式锚点，按输入槽位的存储语义持久化。 */
  private resolveAnchor(
    storage: AnchorStorage,
    input: DrawingAnchorCommandInput,
  ): PersistedDrawingAnchor {
    if (storage === 'vertical') return this.resolveVerticalAnchor(input)
    if (storage === 'horizontal') return resolveHorizontalAnchor(input)
    return this.resolvePointAnchor(input)
  }

  /** 垂直线只持久化时间；价格轴不属于它的文档模型。 */
  private resolveVerticalAnchor(input: DrawingAnchorCommandInput): PersistedDrawingAnchor {
    return {
      id: `anchor-${generateUUID()}`,
      type: 'vertical',
      time: this.requireTimestamp(input),
    }
  }

  /** 普通点锚点同时持久化时间与价格。 */
  private resolvePointAnchor(input: DrawingAnchorCommandInput): PersistedDrawingAnchor {
    return this.createPointAnchor(this.requireTimestamp(input), input.price)
  }

  /** 文档接受任意有限时间；是否可见由当前视图的公共坐标服务决定。 */
  private requireTimestamp(input: DrawingAnchorCommandInput): number {
    const timestamp = input.timestamp
    if (typeof timestamp !== 'number' || !Number.isFinite(timestamp)) {
      throw new KLineChartError(
        DRAWING_ERROR_CODES.INVALID_ANCHOR,
        'Drawing anchor timestamp must be a finite number.',
        {
          details: {
            timestamp: typeof timestamp === 'number' ? timestamp : null,
            ...(input.price === undefined ? {} : { price: input.price }),
          },
        },
      )
    }
    return timestamp
  }

  /** 按输入顺序读取唯一图元；任一 id 不存在时返回空数组。 */
  private getDrawingsByIds(ids: ReadonlyArray<string>): ReadonlyArray<DrawingObject> {
    const uniqueIds = [...new Set(ids)]
    if (uniqueIds.length === 0) return Object.freeze([])
    const drawingsById = new Map(this.listCurrentDrawings().map((drawing) => [drawing.id, drawing]))
    const drawings = uniqueIds.map((id) => drawingsById.get(id))
    return drawings.some((drawing) => drawing === undefined)
      ? Object.freeze([])
      : (drawings as ReadonlyArray<DrawingObject>)
  }

  /** 更新锚点时保留已有锚点 id，避免交互引用失效。 */
  private resolveAnchorsForUpdate(
    id: string,
    inputs: ReadonlyArray<DrawingAnchorCommandInput>,
  ): PersistedDrawingAnchor[] {
    const drawing = this.getDrawing(id)
    if (!drawing) return []
    const anchors = this.resolveAnchors(drawing.kind, inputs)
    return anchors.map((anchor, index) => ({
      ...anchor,
      id: drawing.anchors[index]?.id ?? anchor.id,
    }))
  }

  /** 校验并创建同时包含时间与价格的普通锚点。 */
  private createPointAnchor(timestamp: number, price: number | undefined): PersistedDrawingAnchor {
    return {
      id: `anchor-${generateUUID()}`,
      type: 'point',
      time: timestamp,
      price: requireAnchorPrice(price),
    }
  }
}
