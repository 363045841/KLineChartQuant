/** 市场会话注册表：内置股票、MT5 与 Binance 现货时段，支持注册覆盖及交易时间查询。 */

import type { MarketSessionConfig } from '../../utils/sessionTimeLabels.js'
import { deepFreezeSnapshot } from '../../utils/deepFreezeSnapshot.js'
import { BUILTIN_MARKET_SESSIONS } from './builtinMarketSessions.js'

function isValidSession(config: MarketSessionConfig): boolean {
  if (!config.timeZone.trim() || config.sessions.length === 0) return false
  if (config.slotMinutes !== undefined && config.slotMinutes <= 0) return false
  if (config.dayBoundary !== undefined) {
    const { time, zone } = config.dayBoundary
    if (!/^([01]?[0-9]|2[0-3]):[0-5][0-9]$/.test(time) || !zone.trim()) return false
  }
  return config.sessions.every(
    ({ open, close }) =>
      Number.isFinite(open) && Number.isFinite(close) && open >= 0 && close > open,
  )
}

export class MarketSessionRegistry {
  private readonly sessions = new Map<string, MarketSessionConfig>(
    Object.entries(BUILTIN_MARKET_SESSIONS),
  )

  constructor(overrides?: Readonly<Record<string, MarketSessionConfig>>) {
    for (const [market, config] of Object.entries(overrides ?? {})) {
      this.register(market, config)
    }
  }

  register(market: string, config: MarketSessionConfig): void {
    const id = market.trim()
    if (!id) throw new Error('Market id is required')
    if (!isValidSession(config)) throw new Error(`Invalid market session: ${id}`)
    new Intl.DateTimeFormat('en-US', { timeZone: config.timeZone })
    this.sessions.set(id, deepFreezeSnapshot(config))
  }

  getRequired(market: string): MarketSessionConfig {
    const config = this.sessions.get(market)
    if (!config) throw new Error(`Market session is not registered: ${market}`)
    return config
  }

  /** 查询已注册的市场时段；未注册时返回 undefined，供可选展示功能使用。 */
  get(market: string): MarketSessionConfig | undefined {
    return this.sessions.get(market.trim())
  }
}
