/**
 * brand-check.mjs — CI 品牌一致性校验门禁
 *
 * 校验内容：
 * 1. docs/brand/canonical 下的核心规范矢量文件全部存在且含合法 viewBox；
 * 2. packages/vue/src/brandMark.ts 与规范路径、品牌名 KLineChartQuant 保持一致；
 * 3. packages/vue/src/workspace/assets/kcq-logo.svg 与 docs/brand/canonical/kcq-app-icon.svg 完全同步；
 * 4. 源码与品牌片段中不允许出现小写 l 拼写错误 "KlineChartQuant"；
 * 5. docs/Pics/kcq-logo-horizontal-dark.svg 与浅色源同步。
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
  'docs/brand/canonical/kcq-lockup-horizontal-light.svg',
  'docs/brand/canonical/kcq-lockup-horizontal-dark.svg',
  'docs/brand/canonical/kcq-lockup-stacked-light.svg',
  'docs/brand/canonical/kcq-lockup-stacked-dark.svg',
]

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

// 1. Check brandMark.ts single source of truth
const brandMarkPath = path.join(repoRoot, 'packages/vue/src/brandMark.ts')
const brandMarkSrc = readFileSync(brandMarkPath, 'utf8')
if (!brandMarkSrc.includes(CANONICAL_PATH_256)) {
  errors.push('packages/vue/src/brandMark.ts does not match canonical Candle-Chevron K path')
}
if (!brandMarkSrc.includes("BRAND_NAME = 'KLineChartQuant'")) {
  errors.push("packages/vue/src/brandMark.ts must export BRAND_NAME = 'KLineChartQuant'")
}

// 2. Check workspace kcq-logo.svg sync with canonical app icon
const wsLogo = readFileSync(
  path.join(repoRoot, 'packages/vue/src/workspace/assets/kcq-logo.svg'),
  'utf8',
)
const canonicalAppIcon = readFileSync(
  path.join(repoRoot, 'docs/brand/canonical/kcq-app-icon.svg'),
  'utf8',
)
if (wsLogo !== canonicalAppIcon) {
  errors.push(
    'packages/vue/src/workspace/assets/kcq-logo.svg drifted from docs/brand/canonical/kcq-app-icon.svg',
  )
}

// 3. Guard against lowercase-l "KlineChartQuant" typo in product code & active brand fragments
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

// 4. Verify README dark logo matches light source transform
const lightReadme = readFileSync(path.join(repoRoot, 'docs/Pics/kcq-logo-horizontal.svg'), 'utf8')
const darkReadme = readFileSync(
  path.join(repoRoot, 'docs/Pics/kcq-logo-horizontal-dark.svg'),
  'utf8',
)
const expectedDark = lightReadme.replace(
  'class="brand-ink" fill="#0B0C0F"',
  'class="brand-ink" fill="#F0F6FC"',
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

console.log('brand:check PASSED — canonical vectors, brandMark.ts, icons, and spelling verified.')
