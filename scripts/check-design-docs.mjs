/**
 * 设计文档结构检查：防止文档散落、孤儿文档和断链。
 *
 * 检查内容：
 * - docs/design 根目录只允许 README.md；
 * - 每个语义目录有 README.md 并被根 README 链接；
 * - 目录内每个 Markdown 文档都被目录 README 收录；
 * - docs/ 下 Markdown 的相对链接目标存在；
 * - 当前契约文档不含明显的历史/计划性叙述。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const docsDir = resolve(root, 'docs')
const designDir = resolve(docsDir, 'design')
const historyDir = resolve(designDir, 'history')
const failures = []

/** 把绝对路径转成仓库内可读的 posix 路径。 */
function displayPath(file) {
  return relative(root, file).split(sep).join('/')
}

/** 收集目录下所有 Markdown 文件。 */
function markdownFiles(dir) {
  const files = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = resolve(dir, entry.name)
    if (entry.isDirectory()) files.push(...markdownFiles(fullPath))
    else if (entry.isFile() && entry.name.endsWith('.md')) files.push(fullPath)
  }
  return files
}

/** 读取 Markdown 中的本地链接目标并验证存在性。 */
function checkLinks(file) {
  const content = readFileSync(file, 'utf8')
  const linkPattern = /!?\[[^\]]*\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g
  for (const match of content.matchAll(linkPattern)) {
    const target = match[1]
    if (/^(?:[a-z][a-z0-9+.-]*:|#|\/)/i.test(target)) continue
    const pathPart = target.split(/[?#]/, 1)[0]
    if (!pathPart) continue
    const resolved = resolve(dirname(file), decodeURIComponent(pathPart))
    if (!resolved.startsWith(docsDir)) continue
    if (!statSync(resolved, { throwIfNoEntry: false })) {
      failures.push(`断链：${displayPath(file)} -> ${target}`)
    }
  }
}

/** 检查代码围栏配对。 */
function checkCodeFences(file) {
  const fences = readFileSync(file, 'utf8').match(/^```/gm)?.length ?? 0
  if (fences % 2 !== 0) failures.push(`代码围栏不成对：${displayPath(file)}`)
}

// 根目录只允许 README.md
const rootEntries = readdirSync(designDir, { withFileTypes: true })
const rootMarkdown = rootEntries
  .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
  .map((entry) => entry.name)
for (const name of rootMarkdown) {
  if (name !== 'README.md') failures.push(`docs/design 根目录不允许散落文档：${name}`)
}
if (!rootMarkdown.includes('README.md')) failures.push('缺少 docs/design/README.md')

const rootReadme = readFileSync(resolve(designDir, 'README.md'), 'utf8')
const directories = rootEntries.filter((entry) => entry.isDirectory()).map((entry) => entry.name)

for (const dirName of directories) {
  const dir = resolve(designDir, dirName)
  const readmePath = resolve(dir, 'README.md')
  if (!statSync(readmePath, { throwIfNoEntry: false })) {
    failures.push(`语义目录缺少 README.md：docs/design/${dirName}`)
    continue
  }
  if (!rootReadme.includes(`(${dirName}/README.md)`)) {
    failures.push(`docs/design/README.md 未登记目录：${dirName}`)
  }
  const readme = readFileSync(readmePath, 'utf8')
  const subdirs = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
  for (const file of readdirSync(dir).filter((name) => name.endsWith('.md') && name !== 'README.md')) {
    if (!readme.includes(`(./${file})`)) {
      failures.push(`目录 README 未收录文档：docs/design/${dirName}/${file}`)
    }
  }
  for (const sub of subdirs) {
    if (!readme.includes(`(./${sub}/README.md)`)) {
      failures.push(`目录 README 未收录子目录：docs/design/${dirName}/${sub}`)
    }
  }
}

const forbiddenHistoryPattern =
  /保留历史决策记录|已被.*取代|状态：历史决策记录|此前|原先|旧实现|原实现|改造前|重构前|本次修复|本轮|Phase [0-9]|TODO|FIXME/
const templateDirs = [resolve(docsDir, 'fragments'), resolve(docsDir, 'templates')]
for (const file of markdownFiles(docsDir)) {
  const inTemplate = templateDirs.some((templateDir) => file.startsWith(`${templateDir}${sep}`))
  if (!inTemplate) {
    checkLinks(file)
    checkCodeFences(file)
  }
  const isHistory = file === historyDir || file.startsWith(`${historyDir}${sep}`)
  const isDesignDoc = file.startsWith(`${designDir}${sep}`) && file.split(sep).at(-1) !== 'README.md'
  if (!inTemplate && isDesignDoc && !isHistory) {
    const content = readFileSync(file, 'utf8')
    if (forbiddenHistoryPattern.test(content)) {
      failures.push(`当前契约文档包含历史/计划叙述：${displayPath(file)}`)
    }
  }
}

if (failures.length > 0) {
  console.error(`设计文档检查失败（${failures.length} 项）：`)
  for (const failure of failures) console.error(`- ${failure}`)
  process.exit(1)
}
console.log(`设计文档检查通过：${directories.length} 个语义目录`)
