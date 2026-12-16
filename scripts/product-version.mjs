/**
 * 版本唯一真源：packages/vue/package.json。
 * 桌面打包与夜间版本都从这里读取，仓库里不再维护第二份版本字面量。
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** 仓库根目录：默认由脚本位置推导，测试时传入临时目录。 */
export const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url))

/** 读取产品版本；root 可覆盖以便测试。 */
export function readProductVersion(root = REPO_ROOT) {
  return JSON.parse(readFileSync(path.join(root, 'packages/vue/package.json'), 'utf8')).version
}
