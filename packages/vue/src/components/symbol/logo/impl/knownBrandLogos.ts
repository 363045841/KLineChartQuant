/**
 * 常用跨市场龙头与地区徽标的确定性官方矢量（SVG CDN）映射表。
 *
 * 在宿主未挂载远程目录扫描或首屏离线时，仍可直接渲染高辨识度矢量品牌标；
 * 若外部网络受限，`SymbolAvatar` 会自动无感回退到 `ColorAvatar` 语义单字圆标。
 */

const TV_LOGO_CDN = 'https://s3-symbol-logo.tradingview.com'

const KNOWN_EQUITY_LOGO_SLUGS: Readonly<Record<string, string>> = {
  // 沪深核心龙头
  '600519': 'moutai',
  '000858': 'wuliangye-yibin-co',
  '300750': 'contemporary-amper',
  '300274': 'sungrow-power-supp',
  '002594': 'byd-electronic',
  '601012': 'longi-green-energy-technology',
  '688981': 'semiconductor-manufacturing-international',
  '002371': 'naura-technology-g',
  '688256': 'cambricon-technologies-limited',
  '600036': 'china-merchants-bank',
  '601318': 'ping-an',
  '601899': 'zijin-mining',
  '000333': 'midea',
  '600900': 'china-yangtze-power-coltd',
  '300059': 'east-money-informa',
  '002475': 'luxshare-precision',
  '600276': 'jiangsu-hengrui-pharmaceuticals-coltd',
  '601398': 'industrial-and-commercial-bank-of-china',
  '601138': 'foxconn-industrial-internet',
  '000001': 'ping-an-bank',
  // 港股科技
  '00700': 'tencent',
  '700': 'tencent',
  '09988': 'alibaba',
  '9988': 'alibaba',
  '03690': 'meituan',
  '3690': 'meituan',
  '01810': 'xiaomi',
  '1810': 'xiaomi',
  // 美股科技与芯片龙头
  NVDA: 'nvidia',
  AMD: 'advanced-micro-devices',
  AVGO: 'broadcom',
  QCOM: 'qualcomm',
  MU: 'micron-technology',
  MSFT: 'microsoft',
  GOOGL: 'alphabet',
  GOOG: 'alphabet',
  META: 'meta-platforms',
  AAPL: 'apple',
  TSLA: 'tesla',
  AMZN: 'amazon',
  NFLX: 'netflix',
  ORCL: 'oracle',
  TSM: 'taiwan-semiconductor',
  COIN: 'coinbase',
  JPM: 'jpmorgan-chase',
  V: 'visa',
  LLY: 'eli-lilly',
}

/** 筛选器资产池标签使用的确定性矢量徽标。 */
export const MARKET_BADGE_SVG_URLS = {
  cn: `${TV_LOGO_CDN}/country/CN.svg`,
  us: `${TV_LOGO_CDN}/country/US.svg`,
  hk: `${TV_LOGO_CDN}/country/HK.svg`,
  eu: `${TV_LOGO_CDN}/country/EU.svg`,
  jp: `${TV_LOGO_CDN}/country/JP.svg`,
  crypto: `${TV_LOGO_CDN}/crypto/XTVCBTC.svg`,
} as const

/** 解析常见龙头代码的确定性官方矢量 SVG 地址；未知代码返回 undefined 交由标准回退链处理。 */
export function resolveKnownBrandLogoUrl(symbol: string | undefined): string | undefined {
  if (!symbol) return undefined
  const cleaned = symbol
    .trim()
    .replace(/^(?:SH|SZ|BJ|SSE|SZSE|BSE|HK|HKEX|NASDAQ|NYSE|BINANCE)[.:-]/i, '')
    .replace(/\.(?:SH|SS|SZ|BJ|HK|US)$/i, '')
    .toUpperCase()
  const slug = KNOWN_EQUITY_LOGO_SLUGS[cleaned]
  if (slug) return `${TV_LOGO_CDN}/${slug}.svg`
  return undefined
}
