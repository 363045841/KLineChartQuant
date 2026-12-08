/**
 * 夜间桌面包版本号：<基础版本>-nightly.<上海日期>.<短 sha>。
 * 版本只在 CI 检出副本里写回桌面包清单，不提交进仓库。
 *
 * 用法：
 *   node scripts/desktop-nightly-version.mjs <sha>            # 打印夜间版本
 *   node scripts/desktop-nightly-version.mjs --set <version>  # 写回 packages/desktop-electron/package.json
 */
import { readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

/** 桌面包清单路径：读取基础版本与写回夜间版本都只碰这一处。 */
export const DESKTOP_MANIFEST = fileURLToPath(
  new URL('../packages/desktop-electron/package.json', import.meta.url),
)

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

/** 把夜间版本写回桌面包清单；只改 version，其余字段保持原样。 */
export function writeDesktopVersion(version, manifest = DESKTOP_MANIFEST) {
  if (!/^\d+\.\d+\.\d+(?:-[0-9a-z.-]+)?$/i.test(version)) {
    throw new Error(`夜间版本不合法：${version}`)
  }
  const record = JSON.parse(readFileSync(manifest, 'utf8'))
  record.version = version
  writeFileSync(manifest, `${JSON.stringify(record, null, 2)}\n`)
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : ''
if (invokedPath === fileURLToPath(import.meta.url)) {
  const [argument, value] = process.argv.slice(2)
  if (argument === '--set') {
    if (!value) throw new Error('--set 需要版本号')
    writeDesktopVersion(value)
  } else {
    if (!argument)
      throw new Error('用法：node scripts/desktop-nightly-version.mjs <sha> 或 --set <version>')
    const baseVersion = JSON.parse(readFileSync(DESKTOP_MANIFEST, 'utf8')).version
    process.stdout.write(`${nightlyVersion(baseVersion, argument, shanghaiDate())}\n`)
  }
}
