#!/usr/bin/env node
/**
 * Settings UI 架构检查：在 Stylelint 之外检查静态结构不变量。
 *
 * 负责：Token 定义/消费一致性、设置域无用类与局部变量、页面级 scoped 样式禁令、
 * 通用表单原语反向依赖，以及样式豁免基线不允许包含 Settings 文件。
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const VUE_SRC = path.join(ROOT, 'packages/vue/src')

const SETTINGS_ROOTS = [
  'packages/vue/src/components/settings',
  'packages/vue/src/components/common/settings-item.css',
  'packages/vue/src/components/common/form/BaseField.vue',
  'packages/vue/src/components/market',
  'packages/vue/src/components/shortcut/settings',
  'packages/vue/src/components/theme',
  'packages/vue/src/components/color/impl/ColorPresetPanel.vue',
  'packages/vue/src/features/agent/components/provider',
  'packages/vue/src/features/agent/components/web-search-provider',
  'packages/vue/src/features/agent/components/AgentSettingsPage.vue',
  'packages/vue/src/features/agent/components/AgentToolsPage.vue',
]

/** 页面入口只允许组合设置原语，不允许自己声明 scoped 样式。 */
const PAGE_COMPONENTS = [
  'packages/vue/src/components/settings/impl/ApplicationSettings.vue',
  'packages/vue/src/components/settings/impl/ChartColorSettings.vue',
  'packages/vue/src/components/settings/impl/ChartThemeSettings.vue',
  'packages/vue/src/components/settings/impl/AboutSettings.vue',
  'packages/vue/src/components/market/MarketConnectionDetail.vue',
  'packages/vue/src/components/market/MarketConnectionsOverview.vue',
  'packages/vue/src/features/agent/components/AgentSettingsPage.vue',
  'packages/vue/src/features/agent/components/AgentToolsPage.vue',
  'packages/vue/src/features/agent/components/provider/ProviderCreatePage.vue',
  'packages/vue/src/features/agent/components/provider/ProviderDetailPage.vue',
  'packages/vue/src/features/agent/components/provider/ProviderOverview.vue',
  'packages/vue/src/features/agent/components/web-search-provider/WebSearchProviderDetailPage.vue',
  'packages/vue/src/features/agent/components/web-search-provider/WebSearchProviderOverview.vue',
]

/** 通用表单原语不得反向消费 Settings Token。 */
const COMMON_FORM_FILES = [
  'packages/vue/src/components/common/form/BaseField.vue',
  'packages/vue/src/components/common/form/BaseInput.vue',
  'packages/vue/src/components/common/form/form-control.css',
]

const errors = []

/** 报告一条带文件定位的错误。 */
function fail(file, message) {
  errors.push(`${path.relative(ROOT, file)}: ${message}`)
}

/** 报告一条带文件与行号的错误。 */
function failAt(file, line, message) {
  errors.push(`${path.relative(ROOT, file)}:${line}: ${message}`)
}

/** 递归收集指定路径下的 .vue/.css 文件。 */
function collectFiles(target, out = []) {
  const full = path.join(ROOT, target)
  let stats
  try {
    stats = statSync(full)
  } catch {
    return out
  }
  if (stats.isFile()) {
    if (/\.(vue|css)$/.test(full)) out.push(full)
    return out
  }
  for (const entry of readdirSync(full, { withFileTypes: true })) {
    const next = path.join(target, entry.name)
    if (entry.isDirectory()) collectFiles(next, out)
    else if (/\.(vue|css)$/.test(entry.name)) out.push(path.join(ROOT, next))
  }
  return out
}

/** 提取 Vue SFC 的模板与样式区域；普通 CSS 全部视为样式。 */
function splitSfc(source) {
  if (!source.includes('<template')) return { template: '', style: source }
  const styleIndex = source.indexOf('<style')
  return {
    template: styleIndex === -1 ? source : source.slice(0, styleIndex),
    style: styleIndex === -1 ? '' : source.slice(styleIndex),
  }
}

/** 收集样式中的所有 class 选择器（跳过状态动态前缀由调用方处理）。 */
function cssClasses(style) {
  const withoutComments = style.replace(/\/\*[\s\S]*?\*\//g, '')
  const classes = new Set()
  for (const match of withoutComments.matchAll(/([^{}]+)\{/g)) {
    const selector = match[1].trim()
    if (selector.startsWith('@') || selector.startsWith('%')) continue
    const ownSelector = selector
      .replace(/:deep\([^)]*\)/g, '')
      .replace(/:global\([^)]*\)/g, '')
      .replace(/:slotted\([^)]*\)/g, '')
    for (const name of ownSelector.matchAll(/\.([a-zA-Z_][\w-]*)/g)) classes.add(name[1])
  }
  return classes
}

/** 收集源码中动态拼接的 class 前缀（如 level-list--${layout}）。 */
function dynamicClassPrefixes(source) {
  const prefixes = new Set()
  for (const match of source.matchAll(/([a-zA-Z_][\w-]*--)\$\{/g)) prefixes.add(match[1])
  for (const match of source.matchAll(/['"`](is-|has-)\$\{/g)) prefixes.add(match[1])
  return prefixes
}

/** 扫描所有 Vue / TS 源码，供共享样式类与契约类名的引用判断。 */
function allSourceFiles() {
  const files = []
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walk(full)
      else if (entry.name.endsWith('.vue') || entry.name.endsWith('.ts')) files.push(full)
    }
  }
  walk(VUE_SRC)
  return files.map((file) => ({ file, source: readFileSync(file, 'utf8') }))
}

const settingsFiles = [...new Set(SETTINGS_ROOTS.flatMap((target) => collectFiles(target)))]
const allSources = allSourceFiles()
const globalDynamicPrefixes = new Set()
for (const { source } of allSources) {
  for (const prefix of dynamicClassPrefixes(source)) globalDynamicPrefixes.add(prefix)
}

// 1. 页面组件不得自带 scoped 样式。
for (const page of PAGE_COMPONENTS) {
  const full = path.join(ROOT, page)
  const source = readFileSync(full, 'utf8')
  if (/<style\b/.test(source)) fail(full, '页面组件不得声明局部 <style>，请组合共享设置原语')
}

// 2. 通用表单原语不得依赖 Settings Token。
for (const file of COMMON_FORM_FILES) {
  const full = path.join(ROOT, file)
  const source = readFileSync(full, 'utf8')
  if (source.includes('--settings-')) fail(full, '通用表单原语不得消费 Settings Token')
}

// 3. Settings Token 作用域不得靠不断追加布局类维系。
const tokensFile = path.join(ROOT, 'packages/vue/src/components/settings/impl/settings-tokens.css')
const tokensSource = readFileSync(tokensFile, 'utf8')
const scopeMatch = tokensSource.match(/:where\(([^)]+)\)/)
if (!scopeMatch) {
  fail(tokensFile, '缺少 :where(...) Token 作用域声明')
} else {
  const scopeClasses = scopeMatch[1]
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .sort()
  const allowedScope = ['.settings-list', '.settings-page', '.settings-scope']
  if (scopeClasses.join(',') !== allowedScope.join(',')) {
    fail(tokensFile, `Token 作用域只能包含设置根：${allowedScope.join(', ')}`)
  }
}

// 4. Settings Token 定义与消费一致。
const definedSettingsTokens = new Set(
  [...tokensSource.matchAll(/(--settings-[\w-]+)\s*:/g)].map((m) => m[1]),
)
const allDefinedSettingsTokens = new Set(definedSettingsTokens)
for (const full of settingsFiles) {
  const source = readFileSync(full, 'utf8')
  for (const match of source.matchAll(/(--settings-[\w-]+)\s*:/g))
    allDefinedSettingsTokens.add(match[1])
}
const usedSettingsTokens = new Set()
const tokenConsumers = new Map()
for (const full of settingsFiles) {
  const source = readFileSync(full, 'utf8')
  for (const match of source.matchAll(/var\((--settings-[\w-]+)/g)) {
    usedSettingsTokens.add(match[1])
    const consumers = tokenConsumers.get(match[1]) ?? []
    consumers.push(full)
    tokenConsumers.set(match[1], consumers)
  }
}
for (const [token, consumers] of tokenConsumers) {
  if (!allDefinedSettingsTokens.has(token)) {
    for (const consumer of new Set(consumers))
      fail(consumer, `消费了未定义的 Settings Token ${token}`)
  }
}
for (const token of definedSettingsTokens) {
  if (!usedSettingsTokens.has(token))
    fail(tokensFile, `Settings Token ${token} 未被任何设置样式消费`)
}

// 5. 设置域自定义变量必须被全仓库消费。
const allCssFiles = []
const collectCss = (dir) => {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) collectCss(full)
    else if (entry.name.endsWith('.css')) allCssFiles.push(readFileSync(full, 'utf8'))
  }
}
collectCss(VUE_SRC)
const allSourceTextWithCss = allSources
  .map(({ source }) => source)
  .concat(allCssFiles)
  .join('\n')
for (const full of settingsFiles) {
  const source = readFileSync(full, 'utf8')
  const { style } = splitSfc(source)
  for (const match of style.matchAll(/(--[a-zA-Z][\w-]*)\s*:/g)) {
    const token = match[1]
    if (token.startsWith('--klc-')) continue
    const pattern = new RegExp(`var\\(\\s*${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`)
    if (!pattern.test(allSourceTextWithCss)) fail(full, `局部 CSS 变量 ${token} 定义后未被消费`)
  }
}

// 6. 设置域失效 class 检查：scoped 样式只看本文件，共享样式看全仓库。
const allUsageText = allSources
  .map(({ file, source }) => (file.endsWith('.vue') ? splitSfc(source).template : source))
  .join('\n')
for (const full of settingsFiles) {
  const source = readFileSync(full, 'utf8')
  const { template, style } = splitSfc(source)
  if (!style) continue
  const isScoped = /<style\b[^>]*\bscoped\b/.test(style)
  const prefixes = new Set([...dynamicClassPrefixes(source), ...globalDynamicPrefixes])
  for (const name of cssClasses(style)) {
    if (name.startsWith('is-') || name.startsWith('has-') || name.startsWith('klc-')) continue
    if ([...prefixes].some((prefix) => name.startsWith(prefix))) continue
    const searchText = isScoped ? template : allUsageText
    if (!searchText.includes(name)) fail(full, `失效选择器 .${name} 未在模板或源码中使用`)
  }
}

// 7. Settings 样式里的 @keyframes 必须被动画声明消费。
for (const full of settingsFiles) {
  const source = readFileSync(full, 'utf8')
  const { style } = splitSfc(source)
  for (const match of style.matchAll(/@keyframes\s+([\w-]+)/g)) {
    const name = match[1]
    const uses = allSourceTextWithCss.split(name).length - 1
    if (uses < 2) fail(full, `@keyframes ${name} 定义后未被任何动画声明消费`)
  }
}

// 8. 设置项目标高亮必须由全局 Settings 样式承载，不能靠弹窗 scoped 样式命中 slot 内容。
const targetContractFile = path.join(
  ROOT,
  'packages/vue/src/components/settings/impl/settingsTargets.ts',
)
const targetContract = readFileSync(targetContractFile, 'utf8')
const jumpClassMatch = targetContract.match(
  /export const SETTINGS_JUMP_HIGHLIGHT_CLASS = '([^']+)'/,
)
if (!jumpClassMatch) {
  fail(targetContractFile, '缺少 SETTINGS_JUMP_HIGHLIGHT_CLASS 契约')
} else {
  const jumpClass = jumpClassMatch[1]
  const jumpStyleFile = path.join(
    ROOT,
    'packages/vue/src/components/settings/impl/settings-jump.css',
  )
  const jumpStyle = readFileSync(jumpStyleFile, 'utf8')
  if (!new RegExp(`\\.${jumpClass}\\b`).test(jumpStyle)) {
    fail(jumpStyleFile, `缺少全局跳转高亮样式 .${jumpClass}`)
  }
  for (const full of settingsFiles) {
    const source = readFileSync(full, 'utf8')
    if (!/<style\b[^>]*\bscoped\b/.test(source)) continue
    const { style } = splitSfc(source)
    if (new RegExp(`\\.${jumpClass}\\b`).test(style)) {
      fail(full, `跳转高亮 .${jumpClass} 必须定义在全局 Settings 样式，不能写在 scoped style 中`)
    }
  }
}

// 9. 设置跳转不得自行推算目标几何，高亮由目标元素自身布局承载。
const jumpModuleFile = path.join(
  ROOT,
  'packages/vue/src/components/settings/impl/useSettingsJump.ts',
)
const jumpModuleSource = readFileSync(jumpModuleFile, 'utf8')
if (
  /getBoundingClientRect|getClientRects|scrollTop|offsetTop|offsetHeight/.test(jumpModuleSource)
) {
  fail(jumpModuleFile, '设置跳转不得读取或推算目标几何位置，高亮必须由目标元素自身布局承载')
}

// 10. Settings 域不应带走样式豁免。
const suppressions = JSON.parse(
  readFileSync(path.join(ROOT, 'stylelint-suppressions.json'), 'utf8'),
)
const settingsRelative = new Set(
  settingsFiles.map((file) => path.relative(ROOT, file).replaceAll('\\', '/')),
)
for (const file of Object.keys(suppressions)) {
  if (settingsRelative.has(file))
    fail(path.join(ROOT, 'stylelint-suppressions.json'), `Settings 文件 ${file} 仍保留样式豁免`)
}

// 11. Settings 页面状态提示必须通过共享状态契约渲染。
const STATE_ROLES = new Set(['status', 'alert'])
const INLINE_STATE_CLASSES = ['settings-empty', 'settings-form-error']
const stateContractFiles = new Set(PAGE_COMPONENTS.map((file) => path.join(ROOT, file)))
for (const full of stateContractFiles) {
  const source = readFileSync(full, 'utf8')
  const { template } = splitSfc(source)
  if (!template) continue
  const maskedTemplate = template.replace(/<!--[\s\S]*?-->/g, (comment) =>
    comment.replace(/[^\n]/g, ' '),
  )
  const tagPattern = /<([A-Za-z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g
  for (const match of maskedTemplate.matchAll(tagPattern)) {
    const tag = match[1]
    const attrs = match[2]
    const roleMatch = attrs.match(/(?:^|\s)role\s*=\s*(?:"([^"]*)"|'([^']*)')/)
    const role = roleMatch ? (roleMatch[1] ?? roleMatch[2]) : ''
    const line = source.slice(0, match.index).split('\n').length
    if (tag === 'SettingsPageState') {
      if (!STATE_ROLES.has(role)) {
        failAt(full, line, 'SettingsPageState 必须显式声明 role="status" 或 role="alert"')
      }
      continue
    }
    if (!STATE_ROLES.has(role)) continue
    const hasInlineContract = INLINE_STATE_CLASSES.some((name) =>
      new RegExp(`(?:^|[^\\w-])${name}(?:$|[^\\w-])`).test(attrs),
    )
    if (!hasInlineContract) {
      failAt(
        full,
        line,
        '状态提示必须使用 SettingsPageState 或共享状态类 settings-empty / settings-form-error',
      )
    }
  }
}

// 12. Settings 弹窗使用公共 NavigatorDialog 与 NavigatorDetail 动作栏，不在设置域复制壳或动作行布局。
const settingsDialogFile = path.join(
  ROOT,
  'packages/vue/src/components/settings/impl/ApplicationSettings.vue',
)
const settingsDialogSource = readFileSync(settingsDialogFile, 'utf8')
if (!/<NavigatorDialog\b/.test(splitSfc(settingsDialogSource).template)) {
  fail(settingsDialogFile, '设置弹窗必须通过公共 NavigatorDialog 壳渲染')
}
if (!/import\s+['"]\.\/settings-dialog\.css['"]/.test(settingsDialogSource)) {
  fail(settingsDialogFile, '设置弹窗必须导入 settings-dialog.css')
}
if (!/import\s+['"]\.\/settings-jump\.css['"]/.test(settingsDialogSource)) {
  fail(settingsDialogFile, '设置弹窗必须导入 settings-jump.css')
}
if (!/\buseSettingsJump\s*\(/.test(settingsDialogSource)) {
  fail(settingsDialogFile, '设置弹窗必须接入 useSettingsJump')
}
for (const full of settingsFiles) {
  const source = readFileSync(full, 'utf8')
  if (/settings-action-start\b/.test(source)) {
    fail(
      full,
      '设置动作不能自行用 settings-action-start 拆分，请使用 NavigatorDetail 的 footer 槽位',
    )
  }
}

const navigatorDetailFile = path.join(
  ROOT,
  'packages/vue/src/components/common/navigation/NavigatorDetail.vue',
)
const navigatorDetailSource = readFileSync(navigatorDetailFile, 'utf8')
if (!/<ModalActions\b/.test(splitSfc(navigatorDetailSource).template)) {
  fail(navigatorDetailFile, 'NavigatorDetail 动作栏必须通过 ModalActions 渲染并消费弹窗 inset')
}

// 13. 设置壳样式只拥有设置域自身视觉；公共 Navigator 详情内容盒统一消费 inset 并声明容器查询。
const settingsShellCssFile = path.join(
  ROOT,
  'packages/vue/src/components/settings/impl/settings-dialog.css',
)
const settingsShellCss = readFileSync(settingsShellCssFile, 'utf8')
if (/\.(?:settings-(?:navigator|detail)|navigator-(?:dialog|detail|panel))__/.test(settingsShellCss)) {
  fail(
    settingsShellCssFile,
    '设置壳样式不得跨组件选择 Navigator/Detail 内部类，请通过根节点 CSS 变量传递布局',
  )
}
if (
  !/padding-inline:\s*var\(--base-modal-content-inset\)/.test(navigatorDetailSource) ||
  !/container-type:\s*inline-size/.test(navigatorDetailSource)
) {
  fail(navigatorDetailFile, 'Navigator 详情内容盒必须统一消费 --base-modal-content-inset 并声明容器查询')
}

if (errors.length > 0) {
  process.stderr.write(`Settings UI checks failed (${errors.length}):\n`)
  for (const error of errors) process.stderr.write(`  ${error}\n`)
  process.exit(1)
}
process.stdout.write(`Settings UI checks: ok (${settingsFiles.length} files)\n`)
