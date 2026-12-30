/**
 * gateway.mjs
 *
 * 启动 Go 统一行情网关；开发与连接器脚本共用这一个启动入口。
 */

import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachPrefixedOutput, LOG_COLORS } from './prefixed-output.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')

/**
 * 启动 Go 网关子进程。
 * @returns {import('node:child_process').ChildProcess} 已接好日志前缀的子进程
 */
export function startGateway() {
  console.log('  start gateway（Go 统一行情入口）:8099')
  return attachPrefixedOutput(
    spawn('go', ['run', './cmd/gateway'], {
      cwd: path.join(ROOT, 'apps', 'gateway'),
      stdio: ['inherit', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    }),
    'gateway',
    LOG_COLORS.vite,
  )
}
