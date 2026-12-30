/**
 * connectors.mjs
 *
 * 数据源后端（connector）的启动逻辑，供 `scripts/dev.mjs` 与 `scripts/start-connector.mjs` 复用。
 * 支持名称与别名：gotdx（别名 tdx / g）、binance（别名 bnb）、baostock（别名 b）、mt5（别名 m）、
 * ths（别名 t）、usstock（别名 us）、all（全部）。
 * `all` 不含 mt5、ths 与 usstock：mt5 依赖 Windows + 已登录的 MT5 (Exness) 终端，
 * ths 依赖同花顺 API Key，usstock 依赖 Massive 与 Finnhub API Key，均仅显式启动。
 */

import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { attachPrefixedOutput, LOG_COLORS } from './prefixed-output.mjs'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const PARENT = path.resolve(ROOT, '..')

/** 读取网关配置里的 Connector 端口覆盖；配置缺失时保留默认端口。 */
function gatewayConnectorPorts() {
  try {
    const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'gateway.json'), 'utf8'))
    const ports = {}
    for (const [id, connector] of Object.entries(config.connectors ?? {})) {
      if (!connector || typeof connector.baseUrl !== 'string') continue
      try {
        const port = Number(new URL(connector.baseUrl).port)
        if (Number.isInteger(port) && port > 0 && port <= 65535) ports[id] = port
      } catch {
        // 单个 Connector 地址异常只忽略该端口覆盖。
      }
    }
    return ports
  } catch {
    return {}
  }
}

// 公开演示页来源；loopback 始终放行，无需列入
const DEMO_ORIGIN = 'https://363045841.github.io'

// 各 connector 的启动命令；名称取对象键，desc 与 port 供统一的启动行模板渲染
const CONNECTORS = {
  gotdx: {
    desc: '通达信',
    port: 8080,
    logLabel: 'gotdx',
    logColor: LOG_COLORS.gotdx,
    dir: 'GoTDX-Connector',
    cmd: 'go',
    args: ['run', './services/tdx-api'],
  },
  binance: {
    desc: '现货 K 线与逐笔成交',
    port: 8091,
    logLabel: 'binance',
    logColor: LOG_COLORS.binance,
    dir: 'Binance-Connector',
    cmd: 'go',
    args: ['run', './cmd/binance-connector'],
    // 允许公开演示页直连本机 connector，用户无需再配环境变量
    env: { BINANCE_ALLOWED_ORIGINS: DEMO_ORIGIN },
  },
  baostock: {
    desc: 'BaoStock / TradingView',
    port: 8000,
    logLabel: 'baostock',
    logColor: LOG_COLORS.baostock,
    dir: 'Baostock-Tradingview-Connector',
    cmd: 'uv',
    args: ['run', 'python', './server.py'],
  },
  mt5: {
    desc: '本地终端',
    port: 8090,
    logLabel: 'mt5',
    logColor: LOG_COLORS.mt5,
    dir: 'KCQ-MT5-connector',
    cmd: 'uv',
    args: ['run', 'python', './server.py'],
    // 依赖 Windows + 本机已登录的 MT5 (Exness) 终端，不纳入 `all`，仅显式启动
    includeInAll: false,
  },
  ths: {
    desc: '同花顺 A股/指数/ETF/期货/期权 日线',
    port: 8092,
    logLabel: 'ths',
    logColor: LOG_COLORS.ths,
    dir: 'KCQ-THS-connector',
    cmd: 'uv',
    args: ['run', 'python', './server.py'],
    // 依赖同花顺 API Key（THS_API_KEY 或 ~/.cloudtrade/config.json 的 ths.api_key），
    // 未配置时 probe 返回 degraded；故不纳入 `all`，仅显式启动
    includeInAll: false,
  },
  usstock: {
    desc: '美股逐笔聚合（Finnhub 实时 + Massive 历史，仅常规盘）',
    port: 8096,
    logLabel: 'usstock',
    logColor: LOG_COLORS.usstock,
    dir: 'KCQ-USStocks-connector',
    cmd: 'uv',
    args: ['run', 'python', './server.py'],
    // 依赖 MASSIVE_API_KEY 与 FINNHUB_API_KEY；未配置时 probe 返回 degraded，故仅显式启动
    includeInAll: false,
  },
}

const CONNECTOR_NAMES = Object.keys(CONNECTORS)

// `all` 展开的集合：跳过 includeInAll === false 的 connector（如 mt5）
const ALL_CONNECTOR_NAMES = CONNECTOR_NAMES.filter(
  (name) => CONNECTORS[name].includeInAll !== false,
)

// 名称 → 标准名；`all` 展开为全部
const ALIASES = {
  gotdx: 'gotdx',
  tdx: 'gotdx',
  g: 'gotdx',
  binance: 'binance',
  bnb: 'binance',
  baostock: 'baostock',
  b: 'baostock',
  mt5: 'mt5',
  m: 'mt5',
  ths: 'ths',
  t: 'ths',
  usstock: 'usstock',
  us: 'usstock',
}

// 解析用户输入的名称列表，返回去重后的标准 connector 名称数组
function resolveConnectors(names) {
  const resolved = new Set()
  for (const raw of names) {
    const key = String(raw).toLowerCase().trim()
    if (key === 'all') {
      for (const n of ALL_CONNECTOR_NAMES) resolved.add(n)
      continue
    }
    const target = ALIASES[key]
    if (!target) {
      console.error(
        `  ✗ 未知 connector：${raw}（可用：gotdx / binance / baostock / mt5 / ths / usstock / all）`,
      )
      continue
    }
    resolved.add(target)
  }
  return [...resolved]
}

/**
 * 统一的启动行：`start 名称（描述 :端口） 后端目录`。
 *
 * @param {string} name connector 的规范名称（对象键），同时作为显示名
 * @param {{ desc: string, port: number }} conn connector 定义，读取描述与端口
 * @param {string} cwd 后端目录的绝对路径
 * @returns {string} 带缩进与项目符号的一行文本
 */
function formatStartupLine(name, conn, cwd) {
  return `  • start ${name}（${conn.desc} :${conn.port}） ${cwd}`
}

// 启动解析后的 connector，返回子进程列表（已跳过未安装的目录）
export function startConnectors(names) {
  const children = []
  const configuredPorts = gatewayConnectorPorts()
  for (const name of resolveConnectors(names)) {
    const conn = CONNECTORS[name]
    const port = configuredPorts[name] ?? conn.port
    const cwd = path.join(PARENT, conn.dir)
    if (!fs.existsSync(cwd)) {
      console.error(`  ✗ 未找到 ${conn.dir}，请先运行 pnpm setup:backends 克隆数据源后端`)
      continue
    }
    console.log(formatStartupLine(name, { ...conn, port }, cwd))
    const child = spawn(conn.cmd, conn.args, {
      cwd,
      env: { ...process.env, ...conn.env, PORT: String(port) },
      stdio: ['inherit', 'pipe', 'pipe'],
      detached: process.platform !== 'win32',
    })
    children.push(attachPrefixedOutput(child, conn.logLabel, conn.logColor))
  }
  return children
}
