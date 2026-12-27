/**
 * 跨平台调用 Android Gradle Wrapper。
 *
 * 用法：node scripts/gradle.mjs <task...>；不传任务时默认执行 assembleDebug。
 */
import { spawnSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const androidRoot = resolve(packageRoot, 'android')
const isWindows = process.platform === 'win32'
const wrapper = isWindows ? 'gradlew.bat' : './gradlew'
const tasks = process.argv.slice(2)
const args = tasks.length > 0 ? tasks : ['assembleDebug']

const result = spawnSync(wrapper, args, {
  cwd: androidRoot,
  stdio: 'inherit',
  shell: isWindows,
})

if (result.error) {
  console.error(`[mobile] 无法启动 Gradle：${result.error.message}`)
  process.exit(1)
}
process.exit(result.status ?? 1)
