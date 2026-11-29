/**
 * 服务端配置：只接受显式 flag，缺失直接报错，不提供隐式默认。
 */

/** 服务端配置；每一项都由启动参数决定。 */
export interface ServerConfig {
  readonly port: number
  readonly databasePath: string
  /** Node 自己持有的脚本目录；目录缺失按空目录处理。 */
  readonly scriptsDirectory: string
  /** 基础脚本目录；只读，与 scripts 目录合并加载。 */
  readonly scriptBaseDirectory?: string
  /** 计算线程池容量；脚本执行与编译共用。 */
  readonly workers: number
  /** 启用的数据源 id；由 CLI flag 显式列出。 */
  readonly sources: readonly string[]
  /** 触发记录的全局上限；写满后由存储裁剪最旧记录。 */
  readonly maxLogs: number
}

const FLAG_PATTERN = /^--([a-z-]+)=(.*)$/
const FLAG_NAMES = new Set([
  'port',
  'db',
  'scripts',
  'script-base',
  'workers',
  'sources',
  'max-logs',
])

/** 解析 `--key=value` 形式的参数；未识别或重复的 flag 视为错误。 */
function readFlags(argv: readonly string[]): ReadonlyMap<string, string> {
  const flags = new Map<string, string>()
  for (const argument of argv) {
    const match = FLAG_PATTERN.exec(argument)
    const name = match?.[1]
    if (name === undefined || !FLAG_NAMES.has(name))
      throw new Error(`Unsupported argument: ${argument}`)
    if (flags.has(name)) throw new Error(`Duplicate flag: --${name}`)
    flags.set(name, match?.[2] ?? '')
  }
  return flags
}

/** 读取必填 flag；缺失或空串时明确失败。 */
function requireFlag(flags: ReadonlyMap<string, string>, name: string): string {
  const value = flags.get(name)
  if (value === undefined || value === '') throw new Error(`Missing required flag: --${name}`)
  return value
}

/** 读取可选 flag；缺省返回 undefined，空串视为未提供。 */
function optionalFlag(flags: ReadonlyMap<string, string>, name: string): string | undefined {
  const value = flags.get(name)
  return value === undefined || value === '' ? undefined : value
}

/**
 * 解析服务端配置。
 *
 * @param argv - 进程参数（不含 node 与脚本路径）
 * @returns 端口、数据库、脚本目录、线程数、数据源清单与触发记录上限
 */
export function parseConfig(argv: readonly string[]): ServerConfig {
  const flags = readFlags(argv)
  const port = Number(requireFlag(flags, 'port'))
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error(`--port must be a valid port number: ${port}`)
  const workers = Number(requireFlag(flags, 'workers'))
  if (!Number.isInteger(workers) || workers < 1)
    throw new Error(`--workers must be a positive integer: ${workers}`)
  const maxLogs = Number(requireFlag(flags, 'max-logs'))
  if (!Number.isInteger(maxLogs) || maxLogs < 1)
    throw new Error(`--max-logs must be a positive integer: ${maxLogs}`)
  const sources = requireFlag(flags, 'sources')
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id !== '')
  if (sources.length === 0) throw new Error('--sources must list at least one source id')
  const scriptBaseDirectory = optionalFlag(flags, 'script-base')
  return {
    port,
    databasePath: requireFlag(flags, 'db'),
    scriptsDirectory: requireFlag(flags, 'scripts'),
    ...(scriptBaseDirectory === undefined ? {} : { scriptBaseDirectory }),
    workers,
    sources,
    maxLogs,
  }
}
