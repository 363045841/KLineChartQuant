/**
 * 把 Vue 预览构建产物同步到 Android 本地资源目录。
 *
 * 目标目录是生成物，不提交仓库；构建 APK 前必须先执行，保证 WebView 加载的页面与当前前端一致。
 */
import { cpSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const repoRoot = resolve(packageRoot, '../..')
const source = resolve(repoRoot, 'packages/vue/preview/dist')
const target = resolve(packageRoot, 'android/app/src/main/assets/web')

if (!existsSync(resolve(source, 'index.html'))) {
  console.error(`找不到 Web 构建产物：${source}\n请先在仓库根目录执行 pnpm build:demo`)
  process.exit(1)
}

rmSync(target, { recursive: true, force: true })
mkdirSync(target, { recursive: true })
cpSync(source, target, { recursive: true })
console.log(`[mobile] 已同步 Web 产物到 ${target}`)
