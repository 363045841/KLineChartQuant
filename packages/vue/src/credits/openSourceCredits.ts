// 本文件汇总设置弹窗「开源致谢」展示的包元数据：白名单决定展示范围，元数据来自各包 package.json。
import vueLibPkg from 'vue/package.json'
import piAiPkg from '../../../agent-runtime/node_modules/@earendil-works/pi-ai/package.json'
import agentRuntimePkg from '../../../agent-runtime/package.json'
import corePkg from '../../../core/package.json'
import plotContractsPkg from '../../../plot-contracts/package.json'
import scriptChartPkg from '../../../script-chart/package.json'
import scriptServerPkg from '../../../script-server/package.json'
import scriptPkg from '../../../script/package.json'
import codemirrorPkg from '../../node_modules/codemirror/package.json'
import vuePkg from '../../package.json'
import { PROJECT_REPOSITORY_URL } from '../productLinks.js'

export interface CreditItem {
  /** 展示名：本仓库包省略 npm scope，第三方为完整包名 */
  name: string
  version: string
  license: string
  /** GitHub 仓库页，可点击跳转 */
  url: string
}

export interface CreditSection {
  id: 'workspace' | 'third-party'
  title: string
  items: CreditItem[]
}

/** 展示白名单：只维护包名与分区，版本/许可证/仓库从 package.json 读取 */
const OPEN_SOURCE_WHITELIST = [
  { name: '@363045841yyt/klinechart', section: 'workspace' },
  { name: '@363045841yyt/klinechart-core', section: 'workspace' },
  { name: '@363045841yyt/klinechart-agent-runtime', section: 'workspace' },
  { name: '@363045841yyt/klinechart-plot-contracts', section: 'workspace' },
  { name: '@363045841yyt/klinechart-script', section: 'workspace' },
  { name: '@363045841yyt/klinechart-script-server', section: 'workspace' },
  { name: '@363045841yyt/klinechart-script-chart', section: 'workspace' },
  { name: 'codemirror', section: 'third-party' },
  { name: '@earendil-works/pi-ai', section: 'third-party' },
  { name: 'vue', section: 'third-party' },
] as const

type WhitelistName = (typeof OPEN_SOURCE_WHITELIST)[number]['name']
type WhitelistEntry = (typeof OPEN_SOURCE_WHITELIST)[number]

interface PackageMeta {
  version: string
  license?: string | { type?: string }
  repository?: string | { type?: string; url?: string }
  homepage?: string
}

/**
 * 内部包随产品一起内联发布，不单独维护版本文本；致谢统一展示产品版本，
 * 避免出现与产品脱节的伪版本号。
 */
function withProductVersion(meta: Omit<PackageMeta, 'version'>): PackageMeta {
  return { ...meta, version: vuePkg.version }
}

/** 白名单包 → package.json（构建时内联元数据） */
const PACKAGE_META: Record<WhitelistName, PackageMeta> = {
  '@363045841yyt/klinechart': vuePkg,
  '@363045841yyt/klinechart-core': withProductVersion(corePkg),
  '@363045841yyt/klinechart-agent-runtime': withProductVersion(agentRuntimePkg),
  '@363045841yyt/klinechart-plot-contracts': withProductVersion(plotContractsPkg),
  '@363045841yyt/klinechart-script': withProductVersion(scriptPkg),
  '@363045841yyt/klinechart-script-server': withProductVersion(scriptServerPkg),
  '@363045841yyt/klinechart-script-chart': withProductVersion(scriptChartPkg),
  codemirror: codemirrorPkg,
  '@earendil-works/pi-ai': piAiPkg,
  vue: vueLibPkg,
}

const SECTION_TITLES: Record<'workspace' | 'third-party', string> = {
  workspace: '本仓库包',
  'third-party': '其他开源项目',
}

function readLicense(meta: PackageMeta): string {
  if (typeof meta.license === 'string' && meta.license.length > 0) return meta.license
  if (meta.license && typeof meta.license === 'object' && meta.license.type) {
    return meta.license.type
  }
  return 'UNKNOWN'
}

/**
 * 将 package.json 的 repository / homepage 规范为 https GitHub 仓库页。
 * 支持：完整 git URL、git+https、owner/repo 短写、ssh。
 */
function resolveGithubUrl(meta: PackageMeta, fallback = PROJECT_REPOSITORY_URL): string {
  const raw =
    typeof meta.repository === 'string'
      ? meta.repository
      : meta.repository?.url || meta.homepage || ''

  if (!raw) return fallback

  let s = raw.trim()
  s = s.replace(/^git\+/, '')
  s = s.replace(/^git:\/\//, 'https://')
  s = s.replace(/^ssh:\/\/git@/, 'https://')
  s = s.replace(/^git@github\.com:/, 'https://github.com/')
  s = s.replace(/\.git$/i, '')

  // owner/repo 短写
  if (/^[\w.-]+\/[\w.-]+$/.test(s)) {
    return `https://github.com/${s}`
  }

  // 已是 github http(s)
  const m = s.match(/https?:\/\/(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+/i)
  if (m) return m[0]

  // homepage 若是 github
  if (meta.homepage) {
    const hm = meta.homepage.match(/https?:\/\/(?:www\.)?github\.com\/[\w.-]+\/[\w.-]+/i)
    if (hm) return hm[0]
  }

  return fallback
}

/** npm scope 前缀，本仓库包展示时省略 */
const SCOPE_PREFIX = /^@[^/]+\//

/**
 * 展示名：本仓库包省略 npm scope，第三方保留完整包名以标明发布者。
 */
function toDisplayName(entry: WhitelistEntry): string {
  return entry.section === 'workspace' ? entry.name.replace(SCOPE_PREFIX, '') : entry.name
}

function toCreditItem(entry: WhitelistEntry): CreditItem {
  const meta = PACKAGE_META[entry.name]
  return {
    name: toDisplayName(entry),
    version: meta.version,
    license: readLicense(meta),
    url: resolveGithubUrl(meta),
  }
}

/**
 * 设置弹窗「开源致谢」。
 * 展示范围由 OPEN_SOURCE_WHITELIST 决定；版本、许可证、仓库从 package.json 读取。
 */
export function getOpenSourceCredits(): CreditSection[] {
  const grouped: Record<'workspace' | 'third-party', CreditItem[]> = {
    workspace: [],
    'third-party': [],
  }

  for (const entry of OPEN_SOURCE_WHITELIST) {
    grouped[entry.section].push(toCreditItem(entry))
  }

  return (['workspace', 'third-party'] as const).map((id) => ({
    id,
    title: SECTION_TITLES[id],
    items: grouped[id],
  }))
}
