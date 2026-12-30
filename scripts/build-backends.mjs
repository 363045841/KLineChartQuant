/**
 * 把随桌面端分发的两个 Go connector 编译到
 * `packages/desktop-electron/resources/backends/<platform>-<arch>/`，供 electron-builder
 * 经 `extraResources` 打进安装包。仓库清单见 `packages/desktop-electron/backends.json`，
 * 每次构建严格按清单里的 ref 检出对应提交，不追随远端默认分支；解析到的哈希必须与 ref 一致。
 * 源码缓存到 `node_modules/.tmp/backends`，重复执行会重新检出清单固定的提交。
 *
 * 用法：
 *   node scripts/build-backends.mjs                      # 当前平台（macOS 同时出 x64 / arm64）
 *   node scripts/build-backends.mjs --target win32-x64   # 指定目标，可逗号分隔多个
 *   node scripts/build-backends.mjs --source gotdx=../GoTDX-Connector
 *
 * 要求：本机已安装 Go（版本需满足各仓库 go.mod 的声明）。
 */

import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const DESKTOP = path.join(ROOT, 'packages/desktop-electron')
const MANIFEST = path.join(DESKTOP, 'backends.json')
const SOURCE_CACHE = path.join(ROOT, 'node_modules/.tmp/backends')
const OUTPUT_ROOT = path.join(DESKTOP, 'resources/backends')

// Go 的 GOOS/GOARCH 与 Electron 的平台/架构命名不同，集中映射一次
const GO_OS = { win32: 'windows', darwin: 'darwin', linux: 'linux' }
const GO_ARCH = { x64: 'amd64', arm64: 'arm64' }

/** 默认目标：macOS 需要同时出两种架构，其余平台出当前架构。 */
function defaultTargets() {
  if (process.platform === 'darwin') return ['darwin-arm64', 'darwin-x64']
  const arch = process.arch === 'arm64' ? 'arm64' : 'x64'
  return [`${process.platform}-${arch}`]
}

/** 解析 `--target a,b`；缺省时按当前平台推断。 */
function resolveTargets(argv) {
  const index = argv.indexOf('--target')
  if (index === -1) return defaultTargets()
  return String(argv[index + 1] ?? '')
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
}

/**
 * 解析 `--source <id>=<path>`：复用已有的仓库副本，跳过克隆与远端同步。
 * 只用于离线构建或本地调试版本改动；正常打包走清单里列出的远端仓库默认分支。
 */
function resolveSources(argv) {
  const sources = new Map()
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] !== '--source') continue
    const [id, directory] = String(argv[index + 1] ?? '').split('=')
    if (!id || !directory) throw new Error('--source 需要形如 gotdx=../GoTDX-Connector')
    const resolved = path.resolve(ROOT, directory)
    if (!fs.existsSync(path.join(resolved, 'go.mod')))
      throw new Error(`--source ${id} 指向的目录不是 Go 仓库：${resolved}`)
    sources.set(id, resolved)
  }
  return sources
}

/** 执行命令并把输出交给用户；失败直接终止构建。 */
function run(command, args, options = {}) {
  try {
    execFileSync(command, args, { stdio: 'inherit', ...options })
  } catch (error) {
    if (error.code === 'ENOENT') {
      throw new Error(`未找到 ${command}，请先安装（Go：https://go.dev/dl/）`)
    }
    throw error
  }
}

/** 读取命令输出，用于获取当前检出的 commit 哈希。 */
function capture(command, args) {
  return execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
}

/** 读取目录的 HEAD 哈希；不是 git 仓库或读取失败时返回 `local`。 */
function revisionOf(directory) {
  try {
    return capture('git', ['-C', directory, 'rev-parse', 'HEAD']).trim()
  } catch {
    return 'local'
  }
}

/** 按清单固定提交准备源码副本；返回目录与解析到的 commit 哈希。 */
function ensureSource(backend, override) {
  if (override) return { directory: override, revision: revisionOf(override) }
  if (!/^[0-9a-f]{40}$/.test(backend.ref ?? '')) {
    throw new Error(`${backend.id} 的 ref 必须是完整 40 位 commit SHA，检查 backends.json`)
  }
  const directory = path.join(SOURCE_CACHE, backend.id)
  const cloned = !fs.existsSync(path.join(directory, '.git'))
  if (cloned) {
    fs.mkdirSync(SOURCE_CACHE, { recursive: true })
    console.log(`  • 克隆 ${backend.repo} @ ${backend.ref.slice(0, 12)}`)
    try {
      run('git', ['clone', '--depth', '1', '--no-checkout', backend.repo, directory])
    } catch (error) {
      throw new Error(
        `克隆 ${backend.repo} 失败；离线环境请用 --source ${backend.id}=<本地仓库路径> 复用已有副本。`,
        { cause: error },
      )
    }
  } else {
    console.log(`  • 检出 ${backend.id} @ ${backend.ref.slice(0, 12)}`)
  }
  // 缓存来源必须与清单仓库一致，避免旧缓存指向其他本地副本。
  run('git', ['-C', directory, 'remote', 'set-url', 'origin', backend.repo])
  run('git', ['-C', directory, 'fetch', '--depth', '1', 'origin', backend.ref])
  run('git', [
    '-C',
    directory,
    '-c',
    'advice.detachedHead=false',
    'checkout',
    '--detach',
    '--force',
    'FETCH_HEAD',
  ])
  const revision = revisionOf(directory)
  if (revision !== backend.ref) {
    throw new Error(`${backend.id} 检出提交 ${revision} 与清单 ref ${backend.ref} 不一致`)
  }
  if (!fs.existsSync(path.join(directory, backend.package)))
    throw new Error(`${backend.id} 的检出缺少 ${backend.package}，检查 backends.json 的 package 字段`)
  return { directory, revision }
}

/** 编译单个后端的单个目标，返回产物路径。 */
function build(backend, target, sourceDirectory) {
  const [platform, arch] = target.split('-')
  const goos = GO_OS[platform]
  const goarch = GO_ARCH[arch]
  if (!goos || !goarch)
    throw new Error(`不支持的目标：${target}（可用 win32-x64 / darwin-arm64 / linux-x64 等）`)

  const outputDirectory = path.join(OUTPUT_ROOT, target)
  fs.mkdirSync(outputDirectory, { recursive: true })
  const output = path.join(
    outputDirectory,
    platform === 'win32' ? `${backend.binary}.exe` : backend.binary,
  )
  // 协议契约由主仓单一模块提供：把缓存里的 connector 依赖指向同一份本地生成契约，
  // 避免构建时拉取远端契约或使用各仓旧副本。
  const contractDirectory = path.join(ROOT, 'protocol/generated/go')
  run(
    'go',
    [
      'mod',
      'edit',
      `-replace=github.com/363045841/KLineChartQuant/protocol/generated/go=${contractDirectory}`,
    ],
    { cwd: sourceDirectory },
  )
  run('go', ['build', '-trimpath', '-ldflags', '-s -w', '-o', output, backend.package], {
    cwd: sourceDirectory,
    env: { ...process.env, GOOS: goos, GOARCH: goarch, CGO_ENABLED: '0' },
  })
  return output
}

const argv = process.argv.slice(2)
const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'))
const targets = resolveTargets(argv)
const sources = resolveSources(argv)
if (!targets.length) throw new Error('没有可构建的目标')

console.log(`Go connector 目标：${targets.join(', ')}`)
for (const backend of manifest.backends) {
  const { directory, revision } = ensureSource(backend, sources.get(backend.id))
  console.log(`  • ${backend.id} @ ${revision.slice(0, 12)}`)
  for (const target of targets) {
    const output = build(backend, target, directory)
    const size = (fs.statSync(output).size / 1024 / 1024).toFixed(1)
    console.log(`  ✓ ${path.relative(ROOT, output)}  ${size} MB`)
  }
}
