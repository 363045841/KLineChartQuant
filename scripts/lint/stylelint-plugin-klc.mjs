/**
 * stylelint 插件：ADR 0004「packages/vue/src 不得出现刻度外的原始值」。
 *
 * klc/no-raw-length：padding / margin / gap / border-radius / font-size 不得写原始 px，
 *   改用 tokens-v2（--klc-space-* / --klc-radius-* / --klc-text-*）。
 * klc/no-raw-z-index：z-index 只能是 var(--klc-z-index-*) 或局部层叠的 -1 / 0 / 1。
 * klc/no-raw-color：不得写原始颜色（#hex、rgb()/rgba()/hsl()/hsla()），改用 --klc-color-* /
 *   --klc-elevation-*；color-mix() 内引用 token 是允许的。
 * klc/no-raw-font-family：font-family 只能消费 --klc-* 字体 token（@font-face 定义字面时除外），
 *   字体族只在 styles/typography.css 的排版根声明一次。
 *
 * `var(--token, 16px)` 中的回退值不计入：组件可以带回退值消费尚未发布的 token。
 */
import stylelint from 'stylelint'

const {
  createPlugin,
  utils: { report, ruleMessages, validateOptions },
} = stylelint

const LENGTH_PROPERTIES =
  /^(padding|margin|gap|row-gap|column-gap|border-radius|border-(top|bottom)-(left|right)-radius|border-(start|end)-(start|end)-radius|font-size)(-(top|right|bottom|left|block|inline)(-(start|end))?)?$/

/** 去掉 var(...) 的回退部分，只保留 `var(--name)`，以免把回退值当作原始值。 */
export function stripVarFallbacks(value) {
  let output = ''
  let index = 0
  while (index < value.length) {
    const start = value.indexOf('var(', index)
    if (start === -1) {
      output += value.slice(index)
      break
    }
    output += value.slice(index, start)
    let depth = 0
    let end = start
    for (; end < value.length; end += 1) {
      const char = value[end]
      if (char === '(') depth += 1
      else if (char === ')') {
        depth -= 1
        if (depth === 0) break
      }
    }
    const inner = value.slice(start + 4, end)
    const comma = inner.indexOf(',')
    output += `var(${comma === -1 ? inner : inner.slice(0, comma)})`
    index = end + 1
  }
  return output
}

const lengthRule = 'klc/no-raw-length'
const lengthMessages = ruleMessages(lengthRule, {
  rejected: (property, value) =>
    `Raw "${value}" in "${property}": use a tokens-v2 variable (--klc-space-*, --klc-radius-*, --klc-text-*) (ADR 0004)`,
})

const noRawLength = createPlugin(lengthRule, (enabled) => (root, result) => {
  if (!validateOptions(result, lengthRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    if (!LENGTH_PROPERTIES.test(decl.prop.toLowerCase())) return
    const match = [...stripVarFallbacks(decl.value).matchAll(/(?<![\w-])-?\d*\.?\d+px\b/g)].find(
      (candidate) => Number.parseFloat(candidate[0]) !== 0,
    )
    if (!match) return
    report({
      ruleName: lengthRule,
      result,
      node: decl,
      message: lengthMessages.rejected(decl.prop, match[0]),
      word: match[0],
    })
  })
})
noRawLength.ruleName = lengthRule
noRawLength.messages = lengthMessages

const zRule = 'klc/no-raw-z-index'
const zMessages = ruleMessages(zRule, {
  rejected: (value) =>
    `Raw z-index "${value}": use var(--klc-z-index-*) or the top layer (<dialog>, popover) (ADR 0004)`,
})

const noRawZIndex = createPlugin(zRule, (enabled) => (root, result) => {
  if (!validateOptions(result, zRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    if (decl.prop.toLowerCase() !== 'z-index') return
    const value = stripVarFallbacks(decl.value).trim()
    if (/^var\(--klc-z-index-[\w-]+\)$/.test(value)) return
    if (/^(-1|0|1|auto|inherit|initial|unset|revert)$/.test(value)) return
    report({ ruleName: zRule, result, node: decl, message: zMessages.rejected(decl.value) })
  })
})
noRawZIndex.ruleName = zRule
noRawZIndex.messages = zMessages

const colorRule = 'klc/no-raw-color'
const colorMessages = ruleMessages(colorRule, {
  rejected: (value) =>
    `Raw colour "${value}": use a --klc-color-* / --klc-elevation-* token (ADR 0004)`,
})

const RAW_COLOR = /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?)\(/

const noRawColor = createPlugin(colorRule, (enabled) => (root, result) => {
  if (!validateOptions(result, colorRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    // 自定义属性的定义本身就是 token 层（如组件私有变量），不在此检查。
    if (decl.prop.startsWith('--')) return
    const match = stripVarFallbacks(decl.value).match(RAW_COLOR)
    if (!match) return
    report({
      ruleName: colorRule,
      result,
      node: decl,
      message: colorMessages.rejected(match[0].replace(/\($/, '()')),
      word: match[0],
    })
  })
})
noRawColor.ruleName = colorRule
noRawColor.messages = colorMessages

const familyRule = 'klc/no-raw-font-family'
const familyMessages = ruleMessages(familyRule, {
  rejected: (value) => `Font family "${value}": inherit or use a shared --klc-font-family-* role`,
})

const FONT_ROLE = /^(inherit|var\(--klc-font-(?:family|weight)-(?:ui|mono|brand|brand-cjk)\))$/

const noRawFontFamily = createPlugin(familyRule, (enabled) => (root, result) => {
  if (!validateOptions(result, familyRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    if (decl.prop.toLowerCase() !== 'font-family') return
    // @font-face 是在定义字面本身，只能写真实族名。
    if (decl.parent?.type === 'atrule' && decl.parent.name.toLowerCase() === 'font-face') return
    const value = decl.value.trim()
    if (FONT_ROLE.test(value) && !value.includes('-weight-')) return
    report({
      ruleName: familyRule,
      result,
      node: decl,
      message: familyMessages.rejected(value),
    })
  })
})
noRawFontFamily.ruleName = familyRule
noRawFontFamily.messages = familyMessages

const weightRule = 'klc/no-raw-font-weight'
const weightMessages = ruleMessages(weightRule, {
  rejected: (property, value) =>
    `Use font inheritance or a shared --klc-font-weight-* role instead of "${property}: ${value}"`,
})

const noRawFontWeight = createPlugin(weightRule, (enabled) => (root, result) => {
  if (!validateOptions(result, weightRule, { actual: enabled })) return
  root.walkDecls(/^(font|font-weight)$/i, (decl) => {
    if (decl.parent?.type === 'atrule' && decl.parent.name.toLowerCase() === 'font-face') return
    const value = decl.value.trim()
    if (value === 'inherit') return
    if (
      decl.prop.toLowerCase() === 'font-weight' &&
      FONT_ROLE.test(value) &&
      !value.includes('-family-')
    )
      return
    report({
      ruleName: weightRule,
      result,
      node: decl,
      message: weightMessages.rejected(decl.prop, value),
    })
  })
})

const settingsSizeRule = 'klc/settings-no-raw-size'
const settingsSizeMessages = ruleMessages(settingsSizeRule, {
  rejected: (property, value) =>
    `Raw "${value}" in "${property}": settings UI must consume design or settings tokens`,
})

/** 配置中只在设置域启用的全属性裸尺寸检查；边框/轮廓等装饰性数值不在此列。 */
const noSettingsRawSize = createPlugin(settingsSizeRule, (enabled) => (root, result) => {
  if (!validateOptions(result, settingsSizeRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    const property = decl.prop.toLowerCase()
    if (
      !property.startsWith('--') &&
      /^(?:border(?!-radius)|outline|box-shadow|text-shadow)/.test(property)
    )
      return
    const match = [...decl.value.matchAll(/(?<![\w-])-?\d*\.?\d+px\b/g)].find(
      (candidate) => Number.parseFloat(candidate[0]) !== 0,
    )
    if (!match) return
    report({
      ruleName: settingsSizeRule,
      result,
      node: decl,
      message: settingsSizeMessages.rejected(decl.prop, match[0]),
      word: match[0],
    })
  })
})
noSettingsRawSize.ruleName = settingsSizeRule
noSettingsRawSize.messages = settingsSizeMessages

/** 找到 var() 的顶层 fallback 分隔符，嵌套 var() 内部的逗号不算 fallback。 */
function findVarFallback(value) {
  let index = 0
  while (index < value.length) {
    const start = value.indexOf('var(', index)
    if (start === -1) return null
    let depth = 0
    let end = start
    for (; end < value.length; end += 1) {
      const char = value[end]
      if (char === '(') depth += 1
      else if (char === ')') {
        depth -= 1
        if (depth === 0) break
      }
    }
    const inner = value.slice(start + 4, end)
    let nested = 0
    for (let i = 0; i < inner.length; i += 1) {
      const char = inner[i]
      if (char === '(') nested += 1
      else if (char === ')') nested -= 1
      else if (char === ',' && nested === 0) return inner.slice(0, i).trim()
    }
    index = end + 1
  }
  return null
}

const varFallbackRule = 'klc/settings-no-var-fallback'
const varFallbackMessages = ruleMessages(varFallbackRule, {
  rejected: (name) =>
    `Unexpected fallback in var(${name}): define the token once instead of copying a default`,
})

const noSettingsVarFallback = createPlugin(varFallbackRule, (enabled) => (root, result) => {
  if (!validateOptions(result, varFallbackRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    const name = findVarFallback(decl.value)
    if (!name) return
    report({
      ruleName: varFallbackRule,
      result,
      node: decl,
      message: varFallbackMessages.rejected(name),
    })
  })
})
noSettingsVarFallback.ruleName = varFallbackRule
noSettingsVarFallback.messages = varFallbackMessages

const legacyTokenRule = 'klc/settings-no-legacy-token'
const legacyTokenMessages = ruleMessages(legacyTokenRule, {
  rejected: (token) =>
    `Legacy token "${token}": migrate to tokens-v2 (--klc-space-* / --klc-text-* / --klc-radius-*)`,
})

const noSettingsLegacyToken = createPlugin(legacyTokenRule, (enabled) => (root, result) => {
  if (!validateOptions(result, legacyTokenRule, { actual: enabled })) return
  root.walkDecls((decl) => {
    const match = decl.value.match(/--klc-(?:spacing|typography)-[\w-]+/)
    if (!match) return
    report({
      ruleName: legacyTokenRule,
      result,
      node: decl,
      message: legacyTokenMessages.rejected(match[0]),
      word: match[0],
    })
  })
})
noSettingsLegacyToken.ruleName = legacyTokenRule
noSettingsLegacyToken.messages = legacyTokenMessages

export default [
  noRawLength,
  noRawZIndex,
  noRawColor,
  noRawFontFamily,
  noRawFontWeight,
  noSettingsRawSize,
  noSettingsVarFallback,
  noSettingsLegacyToken,
]
