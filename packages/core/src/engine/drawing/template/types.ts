/**
 * 绘图模板契约层：模板就是一份可复用的设置快照；字段由图元 schema 的 persistable 决定。
 */

import type { DrawingKind } from '../types.js'

/** 一份可复用的图元模板。 */
export type DrawingTemplate = {
  readonly name: string
  /** 设置路径 → 值；只包含 schema 标记为 persistable 的字段。 */
  readonly settings: Readonly<Record<string, unknown>>
}

/** 模板 CRUD 契约：调用方只依赖它，不关心存储介质。 */
export interface DrawingTemplateStore {
  /** 读取某类图元的全部模板。 */
  list(kind: DrawingKind): Promise<DrawingTemplate[]>
  /** 按名称新增或替换模板，返回写入后的完整列表。 */
  upsert(kind: DrawingKind, template: DrawingTemplate): Promise<DrawingTemplate[]>
  /** 按名称删除模板，返回删除后的完整列表。 */
  remove(kind: DrawingKind, name: string): Promise<DrawingTemplate[]>
  /** 关闭底层存储；长期存活的默认仓库不会调用。 */
  dispose(): Promise<void>
}
