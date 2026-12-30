# Connector 出站网络配置控制面

## 边界

- 出站代理配置属于 Connector，不属于行情数据面：不进入 `protocol/v2/protocol.schema.json`、`probe` 或 `SourceCapabilities`。
- 独立控制面 Schema 为 `protocol/v2/connector.schema.json`，由 `protocol/generate.mjs` 生成 TS/Go/Python 类型与运行时守卫；在该仓库生成 `packages/core/src/data/connector/generated.ts`。
- 控制端点与 v2 数据面复用同一 envelope：
  - `GET /api/v2/connector/network`：读取已持久化配置。
  - `PUT /api/v2/connector/network`：校验、原子落盘并热应用；成功返回 `204`。
  - `POST /api/v2/connector/network/test`：用候选草稿访问真实上游只读端点，不保存配置。
- `ConnectorNetworkConfig` 是按 `mode` 判别的联合：
  - `direct`（缺省）：不读取环境代理，直接连接上游。
  - `environment`：按 `HTTP_PROXY` / `HTTPS_PROXY` / `NO_PROXY` 语义读取 Connector 进程环境；只有显式选择时才生效。
  - `manual`：`proxy: { scheme: 'http' | 'socks5', host, port }`。发行版不预置代理地址与端口；`manual` 失败不回退直连。
- Connector 在数据目录原子写入 `network.json`，并在进程内替换网络快照、重建上游连接。前端与 Electron 主进程都不持有代理状态，也不把它写入 localStorage 或行情配置导出。
- REST、SSE、WebSocket、归档下载等所有出站通道共用当前网络快照构造的传输。测试结果按 `proxy-connect` / `proxy-handshake` / `upstream` 报告失败阶段。
- 期权服务采用同一模块：`serve` 暴露控制接口并持有 `network.json`，`collect-options` 每轮采集读取同一配置。

## 前端客户端与消费

- Core 提供 `ConnectorNetworkClient`（`packages/core/src/data/connector/types.ts`）及 HTTP 实现 `createHttpConnectorNetworkClient`（`impl/httpConnectorNetworkClient.ts`）；`fetch` 由宿主注入。
- `MarketDataContext` 通过构造依赖 `connectorNetwork` 暴露 `readConnectorNetwork` / `saveConnectorNetwork` / `testConnectorNetwork`，地址取连接的有效 `baseUrl`（连接地址与数据面共享）。未装配客户端时调用显式失败，不猜测全局 `fetch`。
- 客户端请求与响应全部经过生成守卫：读取/保存超时 10s，测试超时 20s；调用方 `AbortSignal` 与超时合并。
  - HTTP 404 映射为 `UNSUPPORTED_CAPABILITY`（“此连接器不提供代理设置”）。
  - 传输失败映射为 `CONNECTOR_UNREACHABLE`；调用方取消为 `FETCH_ABORTED`。
  - 失败 envelope 保留业务消息；成功 envelope/数据形状不合法失败，不静默补默认值。
  - `save` 仅在 `204` 时成功；其它响应即使可解析也按协议错误处理。
- 数据源管理面板的“网络代理”区块只为拥有 Connector 端点（`baseUrl` 或 `defaultBaseUrl` 存在）的连接渲染，且**始终展示、不折叠**；进入连接详情时立即读取控制面，不渲染加载中间态，读取成功直接显示已保存配置。
  - 404：显示“此连接器不提供代理设置”。
  - 传输不可达：显示“连接器未连接”并提供重试。
  - 其他读取失败：显示错误与重试。
  - 表单草稿只在提交后生效；保存成功由 Connector 热应用，并强制刷新该连接下所有 Provider 的健康状态。测试使用草稿，不保存配置。
  - 切换连接会重置旧状态并通过请求 epoch 丢弃迟到响应。

## 安全与非目标

- 控制端点只接受 loopback 请求，不加入公开演示页 CORS 白名单。远程部署若确需暴露管理接口，必须由部署方显式启用鉴权。
- 需要 HTTP 出站代理的 Connector（Binance、BaoStock/TradingView、THS、OptionData）实现同一控制面契约；纯本地或原始 TCP 连接器（GoTDX、MT5）不提供该接口，前端按“无端点 / 404”区分。
- 旧代理入口（`BINANCE_PROXY`、`KCQ_PROXY_*`、`--proxy`、`config/proxy.json`、`collector.env` 代理项、启动脚本注入）不保留兼容读取。
