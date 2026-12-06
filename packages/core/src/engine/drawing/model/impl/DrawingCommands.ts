/** 已确认图元的唯一写命令入口，统一提交历史与请求重绘。 */

import type { SettingsPatch, SettingsReading } from '@/foundation/settings/index.js'
import { DrawingHistory } from '../../history/impl/DrawingHistory.js'
import type { DrawingObject, PersistedDrawingAnchor } from '../../types.js'
import type {
  CreateDrawingInput,
  DrawingCommandsDependencies,
  DrawingDuplicatePlacement,
  UpdateDrawingPatch,
} from '../types.js'

/** 统一执行已确认图元的写操作，确保每次成功变更都触发重绘。 */
export class DrawingCommands {
  readonly history: DrawingHistory

  constructor(private readonly dependencies: DrawingCommandsDependencies) {
    this.history = new DrawingHistory(dependencies.document, dependencies.requestDraw)
  }

  /** 创建图元并请求重绘。 */
  create(input: CreateDrawingInput): DrawingObject {
    return this.history.run(() => this.dependencies.document.createDrawing(input))
  }

  /** 按源快照克隆整组图元；复制、粘贴与拖拽复制共用，新增与选择变化为一步历史。 */
  duplicate(placements: ReadonlyArray<DrawingDuplicatePlacement>): ReadonlyArray<DrawingObject> {
    return this.history.run(() => this.dependencies.document.duplicateDrawings(placements))
  }

  /** 以完整模型快照更新存在的图元；无匹配图元时不请求重绘。 */
  update(drawing: DrawingObject): DrawingObject | null {
    return this.history.run(() => this.dependencies.document.updateDrawing(drawing))
  }

  /** 解析声明式输入后更新图元；仅供 Agent 等外部协议适配层使用。 */
  updateFromInput(id: string, patch: UpdateDrawingPatch): DrawingObject | null {
    return this.history.run(() => this.dependencies.document.updateDrawingFromInput(id, patch))
  }

  /** 提交交互层拖拽后的已解析锚点。 */
  commitDrag(id: string, anchors: ReadonlyArray<PersistedDrawingAnchor>): DrawingObject | null {
    return this.history.run(() => this.dependencies.document.commitDrawingDrag(id, anchors))
  }

  /** 原子提交一组交互层拖拽后的已解析锚点。 */
  commitDrags(
    updates: ReadonlyArray<{ id: string; anchors: ReadonlyArray<PersistedDrawingAnchor> }>,
  ): ReadonlyArray<DrawingObject> {
    return this.history.run(() => this.dependencies.document.commitDrawingDrags(updates))
  }

  /** 读取一批图元的设置声明、当前值与混合字段。 */
  readSettings(ids: ReadonlyArray<string>): SettingsReading {
    return this.dependencies.document.readSettings(ids)
  }

  /** 原子应用一份设置 patch，作为一步历史提交。 */
  applySettings(ids: ReadonlyArray<string>, patch: SettingsPatch): ReadonlyArray<DrawingObject> {
    return this.history.run(() => this.dependencies.document.applySettings(ids, patch))
  }

  /** 开始设置预览：文档实时变化，但历史与自动保存要等提交。 */
  beginSettingsPreview(): void {
    this.history.beginPreview()
  }

  /** 预览期间直接写文档，不产生历史记录。 */
  previewSettings(ids: ReadonlyArray<string>, patch: SettingsPatch): ReadonlyArray<DrawingObject> {
    if (!this.history.isPreviewing()) {
      throw new Error('Drawing settings preview is not active')
    }
    return this.dependencies.document.applySettings(ids, patch)
  }

  /** 结束设置预览并把全部改动合并成一步历史。 */
  commitSettingsPreview(): void {
    this.history.commitPreview()
  }

  /** 丢弃设置预览并恢复打开前快照。 */
  cancelSettingsPreview(): void {
    this.history.cancelPreview()
  }

  /** 当前是否处于设置预览事务。 */
  isSettingsPreviewing(): boolean {
    return this.history.isPreviewing()
  }

  /**
   * 在同一 Pane 内按目标位置移动用户图元；顺序由本命令统一决定。
   *
   * @param id 图元身份
   * @param index 目标位置，自底层起；缺省放到最上层
   * @returns 图元不存在、不是用户图元或写入失败时为 false
   */
  moveToIndex(id: string, index?: number): boolean {
    return this.history.run(() => {
      const drawing = this.dependencies.document
        .listCurrentDrawings()
        .find((item) => item.id === id)
      if (!drawing || drawing.ownerId !== undefined) return false
      const ordered = this.dependencies.document
        .listCurrentDrawings()
        .filter((item) => item.paneId === drawing.paneId && item.ownerId === undefined)
        .sort((left, right) => (left.zIndex ?? 0) - (right.zIndex ?? 0))
        .map((item) => item.id)
      const from = ordered.indexOf(id)
      if (from < 0) return false
      ordered.splice(from, 1)
      const position =
        index === undefined ? ordered.length : Math.max(0, Math.min(index, ordered.length))
      ordered.splice(position, 0, id)
      return this.dependencies.document.reorderDrawings(drawing.paneId, ordered)
    })
  }

  /** 删除存在的图元；无匹配图元时不请求重绘。 */
  remove(id: string): boolean {
    return this.history.run(() => this.dependencies.document.removeDrawing(id))
  }

  /** 原子删除一批图元。 */
  removeBatch(ids: ReadonlyArray<string>): boolean {
    return this.history.run(() => this.dependencies.document.removeBatch(ids))
  }

  /** 清除全部已确认图元并请求重绘。 */
  clear(): void {
    this.history.run(() => this.dependencies.document.clearDrawings())
  }

  /** 原子替换已确认图元并请求重绘。 */
  importDrawings(drawings: ReadonlyArray<DrawingObject>): void {
    this.history.run(() => this.dependencies.document.replaceDrawings(drawings))
  }

  /** 外部权威状态：不是用户命令，不允许撤回到同步之前。 */
  syncExternalDrawings(drawings: ReadonlyArray<DrawingObject>): void {
    this.dependencies.document.replaceDrawings(drawings)
    this.history.reset()
    this.dependencies.requestDraw()
  }

  dispose(): void {
    this.history.dispose()
  }
}
