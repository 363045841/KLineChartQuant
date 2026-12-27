/**
 * 共享夜间版本号：<产品版本>-nightly.<上海日期>.<短 sha>。
 * 桌面与 Android 构建共用此算法；产品版本来自 packages/vue/package.json，
 * 夜间版本只作为构建参数传给打包脚本，不回写任何清单。
 *
 * 用法：
 *   node scripts/nightly-version.mjs <sha>
 */
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { readProductVersion } from './product-version.mjs'

/**
 * 取上海时区的 YYYYMMDD。
 * GitHub 的 cron 用 UTC，但产物日期按维护者时区落，避免凌晨构建被算到前一天。
 */
export function shanghaiDate(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const value = (type) => parts.find((part) => part.type === type)?.value
  return `${value('year')}${value('month')}${value('day')}`
}

/** 拼出夜间版本；短 sha 取 7 位，测试者从安装包名就能定位提交。 */
export function nightlyVersion(baseVersion, sha, date) {
  if (!/^[0-9a-f]{7,40}$/i.test(sha)) throw new Error(`提交 sha 不合法：${sha}`)
  return `${baseVersion}-nightly.${date}.${sha.slice(0, 7).toLowerCase()}`
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : ''
if (invokedPath === fileURLToPath(import.meta.url)) {
  const [sha] = process.argv.slice(2)
  if (!sha) throw new Error('用法：node scripts/nightly-version.mjs <sha>')
  process.stdout.write(`${nightlyVersion(readProductVersion(), sha, shanghaiDate())}\n`)
}
