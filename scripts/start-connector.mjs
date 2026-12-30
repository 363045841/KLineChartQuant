/**
 * start-connector.mjs
 *
 * 仅启动数据源后端（connector），不启动前端。参数可选，选择启动哪个 connector：
 *
 *   node scripts/start-connector.mjs            # 启动全部 connector（gotdx + binance + baostock，不含 mt5 / ths）
 *   node scripts/start-connector.mjs gotdx      # gotdx 通达信（:8080）
 *   node scripts/start-connector.mjs binance    # Binance 现货行情与逐笔成交（:8091）
 *   node scripts/start-connector.mjs baostock   # BaoStock / TradingView（:8000）
 *   node scripts/start-connector.mjs mt5        # MT5 本地终端（:8090，Windows + 已登录 MT5 (Exness) 终端）
 *   node scripts/start-connector.mjs ths        # 同花顺日线（:8092，需 THS_API_KEY 或 config.json 的 ths.api_key）
 *   node scripts/start-connector.mjs usstock    # 美股逐笔聚合（:8096，需 MASSIVE_API_KEY 与 FINNHUB_API_KEY）
 *   node scripts/start-connector.mjs tdx baostock  # 可同时指定多个，也支持别名
 *   node scripts/start-connector.mjs -o            # 只启动期权服务（采集 + 只读 :8095，不属于 Connector）
 *   node scripts/start-connector.mjs gotdx -o      # connector + 期权服务
 *
 * 需要连同前端一起启动时，使用 `pnpm dev -c <names>`，期权服务用 `pnpm dev -o`。
 */

import { startConnectors } from './connectors.mjs'
import { startGateway } from './gateway.mjs'
import { startOptionService } from './option-service.mjs'
import { manageShutdown } from './lib/managed-shutdown.mjs'

const args = process.argv.slice(2)
// -o 启用期权服务（采集 + 只读 HTTP）；它不属于 Connector，不进入 -c / all。
const withOption = args.includes('-o')
const names = args.filter((arg) => arg !== '-o' && !arg.startsWith('-'))

// 无参时启动 `all`（不含依赖本机 MT5 终端的 mt5）；只传 -o 时只起期权服务
const connectorNames = names.length > 0 ? names : withOption ? [] : ['all']
const children = [
  startGateway(),
  ...startConnectors(connectorNames),
  ...(withOption ? startOptionService() : []),
]

if (children.length === 0) {
  console.error('\n没有可启动的后端。先运行 pnpm setup:backends 克隆数据源后端，再重试。')
  process.exitCode = 1
} else {
  console.log(`\n已启动 ${children.length} 个后端（按 Ctrl+C 结束）。`)
}

manageShutdown(children)
