/**
 * 脚本目录来源：基础目录与 Node 自己的目录都只读。
 *
 * 启动时把各目录下的 `.ts` 合并成一份工作区；脚本身份由文件路径决定。
 * 运行期写入未开放，`save` 明确拒绝，不维护第二份可写状态。
 */
import { readdir, readFile } from 'node:fs/promises'
import { dirname, join, relative, sep } from 'node:path'
import { inspectScript } from '@363045841yyt/klinechart-script'
import type {
  SavedScript,
  ScriptFolder,
  ScriptPersistence,
  ScriptWorkspace,
} from '@363045841yyt/klinechart-script-chart'

/** 一个脚本根目录；label 参与脚本身份，必须稳定。 */
export interface ScriptRoot {
  /** 根名称；写入脚本身份，例如 `base` / `scripts`。 */
  readonly label: string
  readonly directory: string
  /** 目录缺失的处理：true 视为配置错误，false 视为空目录。 */
  readonly required: boolean
}

/** 目录来源的装配选项。 */
export interface FolderScriptPersistenceOptions {
  readonly roots: readonly ScriptRoot[]
}

const SCRIPT_EXTENSION = '.ts'
const SCRIPT_ID_PREFIX = 'script:'

/** 目录缺失的判定；用于区分配置错误与“还没有脚本”。 */
function isNotFound(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT'
}

/** 递归列出根目录下的 `.ts`，返回排序后的相对路径。 */
async function listScriptFiles(root: ScriptRoot): Promise<readonly string[]> {
  try {
    const entries = await readdir(root.directory, { recursive: true, withFileTypes: true })
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(SCRIPT_EXTENSION))
      .map((entry) => relative(root.directory, join(entry.parentPath, entry.name)))
      .sort()
  } catch (error) {
    if (!isNotFound(error)) throw error
    if (!root.required) return []
    throw new Error(`脚本目录不存在：${root.directory}`, { cause: error })
  }
}

/** 相对路径统一为 POSIX；返回去掉扩展名的身份片段。 */
function toIdentityPath(relativePath: string): string {
  return relativePath.split(sep).join('/').slice(0, -SCRIPT_EXTENSION.length)
}

/** 文件所在目录即脚本分组；根目录用空串表达。 */
function toFolder(relativePath: string): string {
  const directory = dirname(relativePath)
  return directory === '.' ? '' : directory.split(sep).join('/')
}

/** 登记分组及其全部祖先；恢复目录要求父目录先存在。 */
function addFolders(
  folders: Map<string, ScriptFolder>,
  kind: ScriptFolder['kind'],
  path: string,
): void {
  if (path === '') return
  const parts = path.split('/')
  let current = ''
  for (const part of parts) {
    current = current === '' ? part : `${current}/${part}`
    folders.set(`${kind}:${current}`, { kind, path: current })
  }
}

/**
 * 创建目录脚本来源。
 *
 * 只负责读取与合并；写入一律拒绝。
 *
 * @param options - 脚本根目录清单
 * @returns 与前端 IndexedDB 实现同契约的只读持久化
 */
export function createFolderScriptPersistence(
  options: FolderScriptPersistenceOptions,
): ScriptPersistence {
  const roots = options.roots

  async function load(): Promise<ScriptWorkspace | null> {
    const scripts: SavedScript[] = []
    const folders = new Map<string, ScriptFolder>()
    for (const root of roots) {
      for (const relativePath of await listScriptFiles(root)) {
        const file = join(root.directory, relativePath)
        let source: string
        let declaration: ReturnType<typeof inspectScript>
        try {
          source = await readFile(file, 'utf8')
          declaration = inspectScript(source)
        } catch (error) {
          throw new Error(`脚本读取失败：${file}`, { cause: error })
        }
        const folder = toFolder(relativePath)
        const id = `${SCRIPT_ID_PREFIX}${root.label}/${toIdentityPath(relativePath)}`
        scripts.push({ id, source, revision: 1, trusted: false, folder })
        addFolders(folders, declaration.kind, folder)
      }
    }
    if (scripts.length === 0 && folders.size === 0) return null
    return { scripts, folders: [...folders.values()] }
  }

  /** 运行期写入未开放；不保留半套可写逻辑。 */
  async function save(): Promise<boolean> {
    throw new Error('脚本目录是只读来源：运行期写入未开放，请把脚本放进脚本目录后重启服务')
  }

  return { load, save }
}
