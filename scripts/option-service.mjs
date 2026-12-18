/**
 * option-service.mjs
 *
 * 启动期权服务：采集循环（每 60 秒）与数据 HTTP（行情只读 + 本机网络配置控制接口，V2 扩展，默认 :8095）。
 * 它不是 Connector：由 dev/start-connector 的 `-o` 显式启用，不进 `-c` 列表。
 */
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachPrefixedOutput, LOG_COLORS } from './prefixed-output.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PARENT = path.resolve(__dirname, '..', '..')
const DIR = 'KCQ-OptionData'
const PORT = 8095
const COLLECT_REPEAT_SECONDS = 60
const STARTUP_HINT = '请先在 KCQ-OptionData 运行 pnpm install --config.minimumReleaseAge=0 && pnpm build'

/** 启动期权查询与采集进程；目录、构建产物或数据根不可用时打印原因并跳过。 */
export function startOptionService() {
  const cwd = path.join(PARENT, DIR)
  if (!fs.existsSync(cwd)) {
    console.error(`  ✗ 未找到 ${DIR}，请先运行 pnpm setup:backends 克隆期权数据服务`)
    return []
  }
  if (!fs.existsSync(path.join(cwd, 'dist', 'cli.js'))) {
    console.error(`  ✗ 未找到 ${DIR}/dist/cli.js；${STARTUP_HINT}`)
    return []
  }
  const root = path.resolve(cwd, process.env.KCQ_DATA_ROOT ?? 'data')
  try {
    fs.mkdirSync(root, { recursive: true })
  } catch (error) {
    console.error(`  ✗ 无法创建期权数据根目录 ${root}：${error instanceof Error ? error.message : error}`)
    return []
  }
  const port = process.env.KCQ_OPTION_PORT ?? String(PORT)
  const env = { ...process.env, KCQ_DATA_ROOT: root }
  console.log(`  • start option（期权服务：采集 + 数据 :${port}） ${cwd}`)
  // 采集循环与数据服务共用数据根；代理配置由运行时 network.json 统一管理，不再由启动参数注入。
  const collectArgs = [
    'dist/cli.js',
    'collect-options',
    '--root',
    root,
    '--repeat-seconds',
    String(COLLECT_REPEAT_SECONDS),
  ]
  const spawnCli = (args) => {
    const child = spawn(process.execPath, args, {
      cwd,
      env,
      stdio: ['inherit', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    })
    return attachPrefixedOutput(child, 'option', LOG_COLORS.option)
  }
  return [
    spawnCli(['dist/cli.js', 'serve']),
    spawnCli(collectArgs),
  ]
}
