/**
 * 品种矢量品牌图标纯函数解析器。
 *
 * 优先级：
 * 1. 数据源显式返回的 `logoUrl`
 * 2. 内置 MOCK 数据源专用的内联矢量标识（不发起外部请求）
 * 3. 确定性矢量 CDN 地址（TradingView S3 SVG / jsDelivr 加密货币 SVG / Elbstream 股票 SVG）
 *    与按市场聚合解析的 TradingView `logoid` 矢量图标（覆盖沪深北 A 股、港股、美股与指数）
 * 4. 去除 ST/N/C 等前缀后的语义化汉字或首字母单字标识
 */
import type { ScannerTickerTarget, SymbolLogoDescriptor, SymbolLogoInput } from '../types.js'
import { resolveKnownBrandLogoUrl } from './knownBrandLogos.js'

/** 指标色板槽位数，对应 ColorTokens.palette 的 i1..i10。 */
export const AVATAR_PALETTE_SIZE = 10

const TV_LOGO_BASE = 'https://s3-symbol-logo.tradingview.com'
const CRYPTO_SVG_CDN_BASE =
  'https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/svg/color'
const EQUITY_SVG_CDN_BASE = 'https://api.elbstream.com/logos/symbol'

const CRYPTO_EXCHANGES = new Set([
  'BINANCE',
  'OKX',
  'BYBIT',
  'COINBASE',
  'BITGET',
  'KRAKEN',
  'GATEIO',
  'HUOBI',
  'HTX',
  'KUCOIN',
  'BITFINEX',
  'DERIBIT',
])

const US_EXCHANGES = new Set(['NASDAQ', 'NYSE', 'AMEX', 'ARCA', 'BATS', 'CBOE'])

const FOREX_EXCHANGES = new Set([
  'FX',
  'FOREX',
  'FX_IDC',
  'OANDA',
  'FXCM',
  'PEPPERSTONE',
  'ICMARKETS',
])

const CRYPTO_QUOTE_SUFFIXES = [
  'USDT',
  'USDC',
  'FDUSD',
  'BUSD',
  'TUSD',
  'USDP',
  'DAI',
  'PYUSD',
  'USD',
  'EUR',
  'BTC',
  'ETH',
  'BNB',
] as const

const CURRENCY_COUNTRY_MAP: Readonly<Record<string, string>> = {
  EUR: 'EU',
  USD: 'US',
  JPY: 'JP',
  GBP: 'GB',
  CNH: 'CN',
  CNY: 'CN',
  HKD: 'HK',
  AUD: 'AU',
  CAD: 'CA',
  CHF: 'CH',
  NZD: 'NZ',
  SGD: 'SG',
  KRW: 'KR',
  INR: 'IN',
}

const COMMODITY_SLUGS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^(?:XAU(?:USD|EUR|GBP|CNH|AUD|JPY)?|GOLD|GC\d*!?)?$/i, ''],
  [/^(?:XAU(?:USD|EUR|GBP|CNH|AUD|JPY)?|GOLD)$/i, 'metal/gold'],
  [/^(?:XAG(?:USD|EUR|GBP|AUD)?|SILVER)$/i, 'metal/silver'],
  [/^XPT(?:USD|EUR)?$/i, 'metal/platinum'],
  [/^XPD(?:USD|EUR)?$/i, 'metal/palladium'],
  [/^(?:USOIL|UKOIL|WTI|BRENT|CL1!|BZ1!)$/i, 'crude-oil'],
]

const US_INDEX_SLUGS: Readonly<Record<string, string>> = {
  SPX: 'indices/s-and-p-500',
  SP500: 'indices/s-and-p-500',
  GSPC: 'indices/s-and-p-500',
  NDX: 'indices/nasdaq-100',
  IXIC: 'indices/nasdaq-composite',
  DJI: 'indices/dow-30',
}

/** 把品种代码散列到 1..AVATAR_PALETTE_SIZE 的色板槽位，跨会话与分组保持稳定。 */
export function symbolPaletteIndex(symbol: string): number {
  let hash = 0
  for (const char of symbol.trim().toUpperCase()) {
    hash = (hash * 31 + (char.codePointAt(0) ?? 0)) % AVATAR_PALETTE_SIZE
  }
  return hash + 1
}

/** 校验显式传入的图标地址协议，拒绝未知伪协议。 */
function sanitizeLogoUrl(raw: string | undefined): string | null {
  const trimmed = raw?.trim() ?? ''
  if (!trimmed) return null
  if (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('data:image/')
  ) {
    return trimmed
  }
  return null
}

/**
 * 提取语义化兜底单字标识。
 *
 * A 股 / 港股等数字代码品种（如 `600519` 贵州茅台、`*ST景峰`、`000300` 沪深300）
 * 若直接取代码首字符只会得到无辨识度的 `6` / `0` / `3`；此时剥离交易状态前缀后取首个汉字。
 */
export function symbolMonogram(symbol: string, name?: string): string {
  const trimmedSymbol = symbol.trim()
  const trimmedName = name?.trim() ?? ''
  const looksNumericCode =
    /^(?:(?:SH|SZ|BJ|SSE|SZSE|BSE|HK|HKEX)[.:-]?)?\d{1,6}(?:\.[A-Za-z]+)?$/i.test(trimmedSymbol)
  if (looksNumericCode && /[\u4e00-\u9fff]/.test(trimmedName)) {
    const cleaned = trimmedName.replace(/^(?:S\*ST|\*ST|SST|ST|XD|XR|DR|N|C)\s*/i, '').trim()
    const cjkMatch = /[\u4e00-\u9fff]/.exec(cleaned) ?? /[\u4e00-\u9fff]/.exec(trimmedName)
    if (cjkMatch?.[0]) return cjkMatch[0]
  }
  if (!trimmedSymbol) return '?'
  const first = Array.from(trimmedSymbol)[0]
  return first ? first.toUpperCase() : '?'
}

/** 从交易对代码中剥离永续/分隔后缀与计价币，提取基础加密资产代号（如 1000PEPEUSDT.P -> PEPE）。 */
export function extractCryptoBaseAsset(symbol: string): string | null {
  let core = symbol
    .trim()
    .toUpperCase()
    .replace(/^(?:BINANCE|OKX|BYBIT|COINBASE|KRAKEN|BITGET):/, '')
    .replace(/(?:\.P|-PERP|_PERP|-SWAP|USDT\.P)$/i, (suffix) =>
      suffix.toUpperCase() === 'USDT.P' ? 'USDT' : '',
    )
  if (core.includes('/') || core.includes('-')) {
    const base = core.split(/[/-]/)[0]?.trim() ?? ''
    const unscaled = base.replace(/^1000+([A-Z]{2,})$/, '$1')
    return /^[A-Z0-9]{2,12}$/.test(unscaled) ? unscaled : null
  }
  for (const quote of CRYPTO_QUOTE_SUFFIXES) {
    if (core.length > quote.length + 1 && core.endsWith(quote)) {
      core = core.slice(0, -quote.length)
      break
    }
  }
  const unscaled = core.replace(/^1000+([A-Z]{2,})$/, '$1')
  return /^[A-Z0-9]{2,12}$/.test(unscaled) ? unscaled : null
}

/** 识别沪深北 A 股及指数并返回 TradingView China 市场键。 */
function resolveChinaTarget(
  rawSymbol: string,
  exchange: string,
  marketModelId: string,
  instrumentType: string,
): ScannerTickerTarget | null {
  const prefixed = /^(?:(SH|SSE|SHSE|SZ|SZSE|BJ|BSE)[.:-]?)?(\d{6})(?:\.(SH|SS|SZ|BJ))?$/i.exec(
    rawSymbol,
  )
  if (!prefixed) return null
  const code = prefixed[2]!
  const hint = (prefixed[1] ?? prefixed[3] ?? exchange).toUpperCase()
  const isChinaExchange =
    hint === 'SH' ||
    hint === 'SS' ||
    hint === 'SSE' ||
    hint === 'SHSE' ||
    hint === 'SZ' ||
    hint === 'SZSE' ||
    hint === 'BJ' ||
    hint === 'BSE' ||
    marketModelId === 'CN'
  if (!isChinaExchange) return null

  if (hint === 'SZ' || hint === 'SZSE') return { market: 'china', ticker: `SZSE:${code}` }
  if (hint === 'BJ' || hint === 'BSE') return { market: 'china', ticker: `BSE:${code}` }
  if (hint === 'SH' || hint === 'SS' || hint === 'SSE' || hint === 'SHSE') {
    return { market: 'china', ticker: `SSE:${code}` }
  }
  // 仅给出 CN 会话但未区分沪深北时，按证券/指数编码段归属交易所。
  if (instrumentType === 'index') {
    return {
      market: 'china',
      ticker: code.startsWith('399') ? `SZSE:${code}` : `SSE:${code}`,
    }
  }
  if (code.startsWith('6') || code.startsWith('9') || code.startsWith('5')) {
    return { market: 'china', ticker: `SSE:${code}` }
  }
  if (code.startsWith('4') || code.startsWith('8')) {
    return { market: 'china', ticker: `BSE:${code}` }
  }
  return { market: 'china', ticker: `SZSE:${code}` }
}

/** 识别港股代码并返回 TradingView Hong Kong 市场键（去前导零，如 00700 -> HKEX:700）。 */
function resolveHongKongTarget(rawSymbol: string, exchange: string): ScannerTickerTarget | null {
  const upperExchange = exchange.toUpperCase()
  const match = /^(?:HKEX:|HK:|SEHK:)?(\d{1,5})(?:\.HK)?$/i.exec(rawSymbol)
  if (!match) return null
  const hasHkSuffix = /\.HK$/i.test(rawSymbol) || /^(?:HKEX|HK|SEHK):/i.test(rawSymbol)
  if (
    !hasHkSuffix &&
    upperExchange !== 'HKEX' &&
    upperExchange !== 'HK' &&
    upperExchange !== 'SEHK'
  ) {
    return null
  }
  const normalized = String(Number.parseInt(match[1]!, 10))
  return normalized && normalized !== 'NaN'
    ? { market: 'hongkong', ticker: `HKEX:${normalized}` }
    : null
}

/** 去重并过滤空候选地址。 */
function uniqueUrls(urls: ReadonlyArray<string | null | undefined>): string[] {
  const seen = new Set<string>()
  for (const url of urls) {
    if (url && !seen.has(url)) seen.add(url)
  }
  return [...seen]
}

/** 解析任意品种的矢量品牌图标候选链、远程目录键与语义兜底标识。 */
export function resolveSymbolLogo(input: SymbolLogoInput): SymbolLogoDescriptor {
  const rawSymbol = input.symbol.trim()
  const exchange = (input.exchange ?? '').trim().toUpperCase()
  const instrumentType = (input.instrumentType ?? '').trim().toLowerCase()
  const source = (input.source ?? '').trim().toLowerCase()
  const marketModelId = (input.marketModelId ?? '').trim().toUpperCase()
  const explicitUrl = sanitizeLogoUrl(input.logoUrl)
  const monogram = symbolMonogram(rawSymbol, input.name)
  const paletteIndex = symbolPaletteIndex(rawSymbol || input.name || '?')

  if ((source === 'mock' || exchange === 'MOCK') && !explicitUrl) {
    return {
      kind: 'mock',
      candidates: [],
      scannerTarget: null,
      monogram,
      paletteIndex,
    }
  }

  const normalizedSymbol = rawSymbol
    .replace(/^[A-Z_]+:/i, '')
    .trim()
    .toUpperCase()

  // 1. 贵金属与大宗能源（确定性 TradingView 矢量 SVG）
  for (const [pattern, slug] of COMMODITY_SLUGS) {
    if (slug && pattern.test(normalizedSymbol)) {
      return {
        kind: 'brand',
        candidates: uniqueUrls([explicitUrl, `${TV_LOGO_BASE}/${slug}.svg`]),
        scannerTarget: null,
        monogram,
        paletteIndex,
      }
    }
  }

  // 2. 常见美股核心指数（确定性 TradingView 矢量 SVG）
  const indexSlug = US_INDEX_SLUGS[normalizedSymbol]
  if (indexSlug) {
    return {
      kind: 'brand',
      candidates: uniqueUrls([explicitUrl, `${TV_LOGO_BASE}/${indexSlug}.svg`]),
      scannerTarget: null,
      monogram,
      paletteIndex,
    }
  }

  // 3. 加密资产（TradingView 矢量 XTVC<BASE>.svg + jsDelivr 开源加密货币矢量图标兜底）
  const looksCryptoPair = /^[A-Z0-9]{2,12}(?:USDT|USDC|FDUSD|BUSD)(?:\.P)?$/.test(normalizedSymbol)
  if (instrumentType === 'crypto' || CRYPTO_EXCHANGES.has(exchange) || looksCryptoPair) {
    const base = extractCryptoBaseAsset(normalizedSymbol)
    return {
      kind: 'brand',
      candidates: uniqueUrls([
        explicitUrl,
        base ? `${TV_LOGO_BASE}/crypto/XTVC${base}.svg` : null,
        base ? `${CRYPTO_SVG_CDN_BASE}/${base.toLowerCase()}.svg` : null,
      ]),
      scannerTarget: null,
      monogram: base ? symbolMonogram(base) : monogram,
      paletteIndex,
    }
  }

  // 4. 外汇货币对（6 位 ISO 货币对 -> 基础货币地区矢量徽标）
  const fxMatch = /^([A-Z]{3})([A-Z]{3})$/.exec(normalizedSymbol)
  if (
    fxMatch &&
    (instrumentType === 'forex' ||
      FOREX_EXCHANGES.has(exchange) ||
      (CURRENCY_COUNTRY_MAP[fxMatch[1]!] !== undefined &&
        CURRENCY_COUNTRY_MAP[fxMatch[2]!] !== undefined))
  ) {
    const region = CURRENCY_COUNTRY_MAP[fxMatch[1]!]
    if (region) {
      return {
        kind: 'brand',
        candidates: uniqueUrls([explicitUrl, `${TV_LOGO_BASE}/country/${region}.svg`]),
        scannerTarget: null,
        monogram,
        paletteIndex,
      }
    }
  }

  // 5. 沪深北 A 股与指数（确定性龙头 SVG 优先 + TradingView China 目录批量解析矢量 SVG）
  const knownEquityUrl = resolveKnownBrandLogoUrl(rawSymbol) ?? null
  const chinaTarget = resolveChinaTarget(rawSymbol, exchange, marketModelId, instrumentType)
  if (chinaTarget) {
    return {
      kind: 'brand',
      candidates: uniqueUrls([explicitUrl, knownEquityUrl]),
      scannerTarget: chinaTarget,
      monogram,
      paletteIndex,
    }
  }

  // 6. 港股（确定性龙头 SVG 优先 + TradingView Hong Kong 目录批量解析矢量 SVG）
  const hkTarget = resolveHongKongTarget(rawSymbol, exchange)
  if (hkTarget) {
    return {
      kind: 'brand',
      candidates: uniqueUrls([explicitUrl, knownEquityUrl]),
      scannerTarget: hkTarget,
      monogram,
      paletteIndex,
    }
  }

  // 7. 美股与 ETF（确定性龙头 SVG 优先 + TradingView America 目录矢量 SVG + Elbstream 兜底）
  const cleanUsTicker = normalizedSymbol.replace(/\.US$/i, '')
  const isUsEquity =
    /^[A-Z]{1,5}(?:[.-][A-Z])?$/.test(cleanUsTicker) &&
    (US_EXCHANGES.has(exchange) ||
      instrumentType === 'stock' ||
      instrumentType === 'etf' ||
      instrumentType === 'fund')
  if (isUsEquity) {
    const tvExchange = US_EXCHANGES.has(exchange) ? exchange : null
    return {
      kind: 'brand',
      candidates: uniqueUrls([
        explicitUrl,
        knownEquityUrl,
        `${EQUITY_SVG_CDN_BASE}/${encodeURIComponent(cleanUsTicker)}?format=svg`,
      ]),
      scannerTarget: tvExchange
        ? { market: 'america', ticker: `${tvExchange}:${cleanUsTicker.replace('-', '.')}` }
        : null,
      monogram,
      paletteIndex,
    }
  }

  return {
    kind: 'brand',
    candidates: uniqueUrls([explicitUrl, knownEquityUrl]),
    scannerTarget: null,
    monogram,
    paletteIndex,
  }
}

/** 由 TradingView logoid 构造官方矢量图标地址。 */
export function tradingViewLogoUrl(logoid: string): string | null {
  const cleaned = logoid
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/\.svg$/i, '')
  if (!cleaned || !/^[A-Za-z0-9/_-]+$/.test(cleaned)) return null
  return `${TV_LOGO_BASE}/${cleaned}.svg`
}
