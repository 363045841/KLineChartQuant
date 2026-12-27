/** 脚本编辑器与宿主的源码仓库契约；不依赖 script 包，保持图表包的 Apache 边界。 */

import type { ChartController } from '@363045841yyt/klinechart-core/controllers'
import type { ScriptLogSource, ScriptRunOptions } from '@363045841yyt/klinechart-plot-contracts'
import type { Diagnostic } from '@codemirror/lint'
import type { InjectionKey, Ref } from 'vue'

/** 编辑器只读取临时计算行情并确保定义已启用。 */
export type ScriptEditorController = Pick<
  ChartController,
  'withIndicatorData' | 'indicators' | 'addIndicator'
>

/** 问题面板的诊断快照；服务或保存失败没有可跳转的位置。 */
export interface ScriptEditorProblem {
  severity: Diagnostic['severity']
  message: string
  source?: string
  location: { from: number; to: number; line: number; column: number } | null
}

/** 编辑器只用于用户脚本源码；未指定归属时按只读处理。 */
export type ScriptIdentity = 'builtin' | 'user'

/** 标签页只读摘要；源码和保存版本由编辑会话独立持有。 */
export interface ScriptEditorTab {
  readonly id: string
  readonly definitionId: string | null
  readonly title: string
  readonly kind: 'indicator' | 'alert' | 'library'
  readonly dirty: boolean
  /** 未保存草稿的落盘目录；已提交文档以仓库记录为准。 */
  readonly folder: string
}

/** 编辑器读取或提交的脚本文档。 */
export interface ScriptEditorDocument {
  readonly kind: 'indicator' | 'alert' | 'library'
  readonly trusted: boolean
  readonly id: string
  readonly definition: { readonly name: string }
  readonly source: string
  readonly revision: number
  readonly identity: ScriptIdentity
  /** 所属文件夹路径，'' 表示分组根。 */
  readonly folder: string
}

/** 文件树中的文件夹；路径按脚本类型隔离。 */
export interface ScriptEditorFolder {
  readonly kind: 'indicator' | 'alert' | 'library'
  readonly path: string
}

/** 文件行指向已保存文档或未保存标签，禁止用同一个字符串混淆两种身份。 */
export type ScriptTreeFileTarget =
  | { readonly kind: 'document'; readonly documentId: string }
  | { readonly kind: 'draft'; readonly tabId: string }

/** 文件树只有文件夹与文件；分组根是 path 为 '' 的文件夹。 */
export type ScriptTreeRow =
  | {
      readonly type: 'folder'
      readonly key: string
      readonly kind: ScriptEditorFolder['kind']
      readonly path: string
      readonly name: string
      readonly depth: number
      readonly expanded: boolean
    }
  | {
      readonly type: 'file'
      readonly key: string
      readonly kind: ScriptEditorFolder['kind']
      readonly target: ScriptTreeFileTarget
      readonly name: string
      readonly folder: string
      readonly depth: number
      readonly tabId: string | null
      readonly readonly: boolean
      readonly dirty: boolean
    }

/** 文件树动作：目录与文件操作共用一份判别联合，跨组件只传这一种消息。 */
export type ScriptTreeAction =
  | {
      readonly type: 'create-file'
      readonly kind: 'indicator' | 'alert' | 'library'
      readonly folder: string
    }
  | {
      readonly type: 'create-folder'
      readonly kind: 'indicator' | 'alert' | 'library'
      readonly path: string
    }
  | {
      readonly type: 'remove-folder'
      readonly kind: 'indicator' | 'alert' | 'library'
      readonly path: string
    }
  | { readonly type: 'copy-file'; readonly id: string }
  | { readonly type: 'delete-file'; readonly id: string }
  | { readonly type: 'delete-draft'; readonly tabId: string }

/** 宿主提供的源码读写接口，统一访问脚本注册时使用的仓库。 */
export interface ScriptSourceStore {
  list(): readonly ScriptEditorDocument[]
  listFolders(): readonly ScriptEditorFolder[]
  /** 创建一个空文件夹；路径用 / 表达层级。 */
  createFolder(folder: ScriptEditorFolder): Promise<void>
  /** 删除文件夹及其内容。 */
  removeFolder(folder: ScriptEditorFolder): Promise<{
    readonly documentIds: readonly string[]
    readonly folders: readonly ScriptEditorFolder[]
  }>
  /** 宿主支持脚本运行输出时提供；纯源码仓库可以省略。 */
  readonly log?: ScriptLogSource
  /** 提供执行能力的宿主复用同一脚本服务；纯源码仓库可省略。 */
  run?(options: ScriptRunOptions): Promise<void>
  read(id: string): ScriptEditorDocument | undefined
  /** 提交一个新脚本，返回分配的稳定 id 与首个版本号。 */
  create(source: string, trusted?: boolean, folder?: string): Promise<ScriptEditorDocument>
  update(
    id: string,
    source: string,
    expectedRevision: number,
    trusted?: boolean,
  ): Promise<ScriptEditorDocument>
  /** 删除指定版本的脚本，持久化成功后通知目录更新。 */
  remove(id: string, expectedRevision: number): Promise<void>
}

/** 应用源码仓库注入键；图表与编辑器共用。 */
export const SCRIPT_SOURCE_STORE_KEY: InjectionKey<
  ScriptSourceStore | Readonly<Ref<ScriptSourceStore | undefined>>
> = Symbol('ScriptSourceStore')

/** 脚本编辑器页面阶段；files 是根页，editor 是详情页。 */
export type ScriptEditorPage = 'files' | 'editor'

/** 编辑详情层载荷；只表达页面阶段，不复制当前标签等编辑会话状态。 */
export interface ScriptEditorTarget {
  readonly page: 'editor'
}

/**
 * 校验历史快照中的编辑详情页标识。
 *
 * @param value 待校验页面标识
 * @returns 是否为合法的编辑详情页
 */
export function isScriptEditorPage(value: string): value is ScriptEditorTarget['page'] {
  return value === 'editor'
}
