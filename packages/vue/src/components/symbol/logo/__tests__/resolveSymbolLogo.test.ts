/** 表驱动验证各市场矢量品牌图标候选链、TradingView 目录目标与语义化单字兜底。 */
import { describe, expect, it } from 'vitest'
import {
  extractCryptoBaseAsset,
  resolveSymbolLogo,
  symbolMonogram,
} from '../impl/resolveSymbolLogo.js'
import type { SymbolLogoInput } from '../types.js'

describe('symbolMonogram', () => {
  it.each([
    ['600519', '贵州茅台', '贵'],
    ['300750', '宁德时代', '宁'],
    ['000001', '*ST景峰', '景'],
    ['600123', 'N新股', '新'],
    ['000300', '沪深300', '沪'],
    ['HKEX:00700', '腾讯控股', '腾'],
    ['AAPL', 'Apple Inc.', 'A'],
    ['btcusdt', 'BTC / USDT', 'B'],
    ['   ', undefined, '?'],
  ] as const)('maps (%s, %s) -> %s', (symbol, name, expected) => {
    expect(symbolMonogram(symbol, name)).toBe(expected)
  })
})

describe('extractCryptoBaseAsset', () => {
  it.each([
    ['BTCUSDT', 'BTC'],
    ['BTCUSDT.P', 'BTC'],
    ['1000PEPEUSDT.P', 'PEPE'],
    ['ETH/USDC', 'ETH'],
    ['SOL-USD', 'SOL'],
    ['BINANCE:BNBUSDT', 'BNB'],
  ] as const)('extracts base asset %s -> %s', (symbol, expected) => {
    expect(extractCryptoBaseAsset(symbol)).toBe(expected)
  })
})

describe('resolveSymbolLogo', () => {
  it.each<{
    label: string
    input: SymbolLogoInput
    kind: 'mock' | 'brand'
    candidates: readonly string[]
    scannerTarget: { market: string; ticker: string } | null
    monogram: string
  }>([
    {
      label: 'mock source renders dedicated inline vector mark without CDN URLs',
      input: { symbol: 'MOCK', name: 'Mock infinite daily bars', source: 'mock', exchange: 'MOCK' },
      kind: 'mock',
      candidates: [],
      scannerTarget: null,
      monogram: 'M',
    },
    {
      label: 'Binance spot crypto resolves TradingView & jsDelivr vector SVGs',
      input: {
        symbol: 'BTCUSDT',
        name: 'BTC / USDT',
        exchange: 'BINANCE',
        instrumentType: 'crypto',
      },
      kind: 'brand',
      candidates: [
        'https://s3-symbol-logo.tradingview.com/crypto/XTVCBTC.svg',
        'https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/svg/color/btc.svg',
      ],
      scannerTarget: null,
      monogram: 'B',
    },
    {
      label: 'Shanghai A-share targets TradingView China scanner with Hanzi monogram fallback',
      input: {
        symbol: '600519',
        name: '贵州茅台',
        exchange: 'SH',
        marketModelId: 'CN',
        instrumentType: 'stock',
      },
      kind: 'brand',
      candidates: [],
      scannerTarget: { market: 'china', ticker: 'SSE:600519' },
      monogram: '贵',
    },
    {
      label: 'Shenzhen ChiNext A-share targets SZSE scanner',
      input: {
        symbol: '300750',
        name: '宁德时代',
        exchange: 'SZ',
        marketModelId: 'CN',
        instrumentType: 'stock',
      },
      kind: 'brand',
      candidates: [],
      scannerTarget: { market: 'china', ticker: 'SZSE:300750' },
      monogram: '宁',
    },
    {
      label: 'HKEX trims leading zeros for TradingView Hong Kong scanner',
      input: {
        symbol: '00700',
        name: '腾讯控股',
        exchange: 'HKEX',
        instrumentType: 'stock',
      },
      kind: 'brand',
      candidates: [],
      scannerTarget: { market: 'hongkong', ticker: 'HKEX:700' },
      monogram: '腾',
    },
    {
      label: 'US equity pairs TradingView America scanner with Elbstream SVG fallback',
      input: {
        symbol: 'AAPL',
        name: 'Apple Inc.',
        exchange: 'NASDAQ',
        instrumentType: 'stock',
      },
      kind: 'brand',
      candidates: ['https://api.elbstream.com/logos/symbol/AAPL?format=svg'],
      scannerTarget: { market: 'america', ticker: 'NASDAQ:AAPL' },
      monogram: 'A',
    },
    {
      label: 'Spot Gold resolves TradingView gold vector SVG',
      input: { symbol: 'XAUUSD', name: 'Gold vs US Dollar', exchange: 'OANDA' },
      kind: 'brand',
      candidates: ['https://s3-symbol-logo.tradingview.com/metal/gold.svg'],
      scannerTarget: null,
      monogram: 'X',
    },
    {
      label: 'FX pair resolves base currency region vector SVG',
      input: { symbol: 'EURUSD', name: 'EUR / USD', instrumentType: 'forex' },
      kind: 'brand',
      candidates: ['https://s3-symbol-logo.tradingview.com/country/EU.svg'],
      scannerTarget: null,
      monogram: 'E',
    },
    {
      label: 'Explicit instrument logoUrl takes top priority ahead of market fallbacks',
      input: {
        symbol: 'AAPL',
        exchange: 'NASDAQ',
        instrumentType: 'stock',
        logoUrl: 'https://cdn.example.com/logos/aapl.svg',
      },
      kind: 'brand',
      candidates: [
        'https://cdn.example.com/logos/aapl.svg',
        'https://api.elbstream.com/logos/symbol/AAPL?format=svg',
      ],
      scannerTarget: { market: 'america', ticker: 'NASDAQ:AAPL' },
      monogram: 'A',
    },
  ])('$label', ({ input, kind, candidates, scannerTarget, monogram }) => {
    const result = resolveSymbolLogo(input)
    expect(result.kind).toBe(kind)
    expect(result.candidates).toEqual(candidates)
    expect(result.scannerTarget).toEqual(scannerTarget)
    expect(result.monogram).toBe(monogram)
  })
})
