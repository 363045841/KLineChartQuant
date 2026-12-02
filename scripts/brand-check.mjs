/**
 * brand-check.mjs — CI 品牌一致性校验门禁
 *
 * 校验内容：
 * 1. docs/brand/canonical 下的核心规范矢量文件全部存在且含合法 viewBox；
 * 2. packages/vue/src/brandMark.ts 与规范路径、品牌名 KLineChartQuant 保持一致；
 * 3. packages/vue/src/workspace/assets/kcq-logo.svg 与 docs/brand/canonical/kcq-app-icon.svg 完全同步；
 * 4. 按钮绿标、README 明暗横版标识与规范资产完全同步，且使用纯色 Leaf Green 官方色；
 * 5. 源码与品牌片段中不允许出现小写 l 拼写错误 "KlineChartQuant"；
 * 6. docs/Pics/kcq-logo-horizontal-dark.svg 与浅色源的字标派生关系正确；
 * 7. 品牌文档与 DTCG token 记录 Leaf Green 官方色值。
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const errors = []

const CANONICAL_PATH_256 =
  'M46 16H78V66H112V190H78V240H46V190H12V66H46ZM180 16H244L178 128L244 240H180L128 152V104Z'

const REQUIRED_CANONICAL_FILES = [
  'docs/brand/VISUAL_IDENTITY.md',
  'docs/brand/LICENSES.md',
  'docs/brand/AGENTS.md',
  'docs/brand/canonical/kcq-brand-tokens.dtcg.json',
  'docs/brand/canonical/kcq-symbol-mono.svg',
  'docs/brand/canonical/kcq-symbol-light.svg',
  'docs/brand/canonical/kcq-symbol-dark.svg',
  'docs/brand/canonical/kcq-symbol-cobalt.svg',
  'docs/brand/canonical/kcq-favicon.svg',
  'docs/brand/canonical/kcq-app-icon.svg',
  'docs/brand/canonical/kcq-app-icon-fullbleed.svg',
  'docs/brand/canonical/kcq-button-mark-green.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-green-light.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-green-dark.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-light.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-dark.svg',
  'docs/brand/canonical/kcq-lockup-stacked-light.svg',
  'docs/brand/canonical/kcq-lockup-stacked-dark.svg',
]

/** 读取仓库内文件；缺失时返回空串并把错误记入统一清单。 */
function read(rel) {
  const full = path.join(repoRoot, rel)
  if (!existsSync(full)) {
    errors.push(`Missing file: ${rel}`)
    return ''
  }
  return readFileSync(full, 'utf8')
}

/** 断言两个资产字节一致，避免下游手改造成漂移。 */
function assertSynced(actualRel, canonicalRel) {
  if (read(actualRel) !== read(canonicalRel)) {
    errors.push(`${actualRel} drifted from ${canonicalRel}`)
  }
}

for (const rel of REQUIRED_CANONICAL_FILES) {
  const full = path.join(repoRoot, rel)
  if (!existsSync(full)) {
    errors.push(`Missing canonical brand asset: ${rel}`)
    continue
  }
  if (rel.endsWith('.svg')) {
    const svg = readFileSync(full, 'utf8')
    if (!svg.includes('<svg') || !svg.includes('viewBox=')) {
      errors.push(`Invalid SVG (missing <svg> or viewBox): ${rel}`)
    }
  }
}

// 1. brandMark.ts 仍是 Candle-Chevron K 几何与品牌名的唯一来源。
const brandMarkSrc = read('packages/vue/src/brandMark.ts')
if (!brandMarkSrc.includes(CANONICAL_PATH_256)) {
  errors.push('packages/vue/src/brandMark.ts does not match canonical Candle-Chevron K path')
}
if (!brandMarkSrc.includes("BRAND_NAME = 'KLineChartQuant'")) {
  errors.push("packages/vue/src/brandMark.ts must export BRAND_NAME = 'KLineChartQuant'")
}

// 2. 应用图标与按钮绿标的仓库副本必须与规范资产一致。
assertSynced(
  'packages/vue/src/workspace/assets/kcq-logo.svg',
  'docs/brand/canonical/kcq-app-icon.svg',
)
assertSynced(
  'packages/vue/src/workspace/assets/kcq-button-mark-green.svg',
  'docs/brand/canonical/kcq-button-mark-green.svg',
)

// 2b. 应用图标必须是纯色深底 + 白 K，禁止 Cobalt 光轴与渐变残留。
for (const rel of [
  'docs/brand/canonical/kcq-app-icon.svg',
  'docs/brand/canonical/kcq-app-icon-fullbleed.svg',
]) {
  const svg = read(rel)
  if (!svg.includes('#0B0D12') || !svg.includes('id="kcq-mark-frost"')) {
    errors.push(`${rel} must use solid #0B0D12 and the faint kcq-mark-frost mark`)
  }
  for (const banned of ['radialGradient', 'filter=', '#4C77C6', '#5C8FF0', '#141822']) {
    if (svg.includes(banned)) errors.push(`${rel} must not contain ${banned}`)
  }
}

// 3. 绿标与 README 横版标识必须使用纯色 Leaf Green 圆底和纯白 Candle-Chevron K。
const LEAF_COLORS = ['#2E6B3A', '#FFFFFF']
/** Candle-Chevron K 必须按此变换缩入 256 圆内，否则四角会溢出绿圆。 */
const MARK_TRANSFORM = 'translate(54 54) scale(0.58)'
for (const rel of [
  'docs/brand/canonical/kcq-button-mark-green.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-green-light.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-green-dark.svg',
]) {
  const svg = read(rel)
  for (const color of LEAF_COLORS) {
    if (!svg.includes(color)) errors.push(`${rel} is missing canonical Leaf Green color ${color}`)
  }
  if (!svg.includes(CANONICAL_PATH_256)) {
    errors.push(`${rel} is missing canonical Candle-Chevron K path`)
  }
  if (!svg.includes(MARK_TRANSFORM)) {
    errors.push(`${rel} is missing centered mark transform ${MARK_TRANSFORM}`)
  }
  if (!svg.includes('id="kcq-mark-frost"')) {
    errors.push(`${rel} is missing the faint kcq-mark-frost mark gradient`)
  }
  if (svg.includes('url(#kcq-leaf-')) {
    errors.push(`${rel} must use a solid disc without gradients or glow filters`)
  }
}
assertSynced(
  'docs/Pics/kcq-logo-horizontal.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-green-light.svg',
)
assertSynced(
  'docs/Pics/kcq-logo-horizontal-dark.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-green-dark.svg',
)

// 4. 品牌文档与 DTCG token 必须记录官方纯色绿值与主题字标色。
for (const rel of [
  'docs/brand/VISUAL_IDENTITY.md',
  'docs/brand/AGENTS.md',
  'docs/brand/canonical/kcq-brand-tokens.dtcg.json',
]) {
  const content = read(rel)
  for (const color of ['#2E6B3A', '#FFFFFF', '#0B0C0F', '#F0F6FC', '#0B0D12']) {
    if (!content.includes(color)) errors.push(`${rel} must document brand color ${color}`)
  }
}

// 5. 防止小写 l 拼写错误 "KlineChartQuant" 回流到产品代码与活跃品牌片段。
const SCAN_DIRS = ['packages/vue/src', 'docs/fragments']
const TYPO_REGEX = /\bKlineChartQuant\b/g

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      walk(full)
    } else if (/\.(ts|tsx|vue|md|svg)$/.test(entry)) {
      const content = readFileSync(full, 'utf8')
      if (TYPO_REGEX.test(content)) {
        errors.push(
          `Brand spelling typo "KlineChartQuant" found in ${path.relative(repoRoot, full)}`,
        )
      }
    }
  }
}

for (const dir of SCAN_DIRS) {
  const full = path.join(repoRoot, dir)
  if (existsSync(full)) walk(full)
}

// 6. README 深色横版标识只改变字标填充，绿圆底与 K 主标保持完全一致。
const lightReadme = read('docs/Pics/kcq-logo-horizontal.svg')
const darkReadme = read('docs/Pics/kcq-logo-horizontal-dark.svg')
const expectedDark = lightReadme.replace(
  'class="wordmark" fill="#0B0C0F"',
  'class="wordmark" fill="#F0F6FC"',
)
if (darkReadme !== expectedDark) {
  errors.push(
    'docs/Pics/kcq-logo-horizontal-dark.svg is out of sync; run "node scripts/generate-readmes.mjs"',
  )
}

if (errors.length > 0) {
  console.error(`brand:check FAILED (${errors.length} issue(s)):`)
  for (const err of errors) console.error(`  ✗ ${err}`)
  process.exit(1)
}

console.log(
  'brand:check PASSED — solid Leaf Green lockups, brandMark.ts, icons, and spelling verified.',
)
