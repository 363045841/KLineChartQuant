/**
 * 内置行情数据源集中注册表
 * 数据源的展示元数据与出厂默认地址的单一事实来源，UI 面板与 Provider 装配共用
 */

import { DataSource } from '@363045841yyt/klinechart-plot-contracts'
import type { StreamChannel } from '@/data/stream/types.js'
import type { MarketSessionConfig } from '@/foundation/utils/sessionTimeLabels.js'

/** 本地默认行情服务地址，可通过数据源运行时配置覆盖 */
export const DEFAULT_V1_BASE_URL = 'http://127.0.0.1:8080'

/** 数据源注册声明：集中承载展示信息、出厂默认地址与私有会话覆盖；共享会话只在 builtinMarketSessions.json 定义。 */
export interface DataSourceRegistration {
  id: string
  connectionId?: string
  displayName: string
  description?: string
  defaultBaseUrl?: string
  /** 仅声明内置表没有的私有会话；共享时段不得在此重复定义。 */
  marketSessions?: Readonly<Record<string, MarketSessionConfig>>
  /**
   * 该 Connector 提供的实时通道列表；键就是通道，装配时挂载对应传输。
   * 历史源没有实时通道，保持未声明；探测结果不参与通道判定。
   */
  streams?: ReadonlyArray<StreamChannel>
}

/** 内置数据源注册表 */
export const dataSourceRegistry = {
  binance: {
    id: DataSource.binance,
    displayName: 'Binance Spot / Perp',
    description: 'Binance 现货与 USDT-M 永续 K 线、真实逐笔成交',
    defaultBaseUrl: 'http://127.0.0.1:8091',
    streams: ['bars', 'quotes'],
  },
  gotdx: {
    id: DataSource.gotdx,
    displayName: 'GOTDX',
    description: 'TDX data connector, source: https://github.com/363045841/GoTDX-Connector',
    defaultBaseUrl: DEFAULT_V1_BASE_URL,
    streams: ['bars', 'quotes'],
  },
  mock: {
    id: DataSource.mock,
    displayName: 'Mock',
    description: 'Provides one on-demand infinite daily series (MOCK) for local rendering',
  },
  baostock: {
    id: DataSource.baoStock,
    connectionId: 'baostock-tradingview',
    displayName: 'BaoStock',
    description:
      'BaoStock data connector, source: https://github.com/363045841/Baostock-Tradingview-Connector',
    defaultBaseUrl: 'http://127.0.0.1:8000',
    streams: ['quotes'],
  },
  tradingview: {
    id: DataSource.tradingView,
    connectionId: 'baostock-tradingview',
    displayName: 'TradingView',
    description:
      'Tradingview data connector, source: https://github.com/363045841/Baostock-Tradingview-Connector',
    defaultBaseUrl: 'http://127.0.0.1:8000',
    streams: ['quotes'],
  },
  mt5: {
    id: DataSource.mt5,
    displayName: 'MT5 (Exness)',
    description:
      'MT5 local terminal connector (Exness), source: https://github.com/EliteOtaku/KCQ-MT5-connector',
    defaultBaseUrl: 'http://127.0.0.1:8090',
    streams: ['bars', 'quotes'],
    // MT5 品种（外汇/加密/金属 CFD）近似 7x24，会话定义见内置表 MT5（UTC）
  },
  ths: {
    id: DataSource.ths,
    displayName: '同花顺 THS',
    description:
      '同花顺(fuyao) A股/指数/ETF/期货/期权日线连接器, source: https://github.com/EliteOtaku/KCQ-THS-connector',
    defaultBaseUrl: 'http://127.0.0.1:8092',
    streams: ['quotes'],
    // 上游端外仅提供日线级行情。A股/指数/ETF 的品种声明 marketModelId='CN'（复用内置
    // Asia/Shanghai 会话）；期货/期权的交易时段（含夜盘）与股票不同，其品种不带
    // marketModelId，故此处无需声明额外 marketSessions。
  },
  usstock: {
    id: DataSource.usstock,
    displayName: '美股·逐笔聚合（实验）',
    description:
      '日内分钟由 Finnhub 逐笔成交本地聚合，历史分钟由 Massive 1 分钟线回填；日/周/月线历史来自 Massive 日线、当日由实时分钟聚合；仅常规交易时段、不复权，非交易所官方 K 线，盘中可能缺分钟，成交量口径可能不完整，仅个人参考。',
    defaultBaseUrl: 'http://127.0.0.1:8096',
    streams: ['bars', 'quotes'],
  },
} as const satisfies Record<string, DataSourceRegistration>
