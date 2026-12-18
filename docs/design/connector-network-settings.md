# Connector 出站网络配置控制面

## 背景

行情数据面已有统一的 V2 协议（Schema 生成 DTO 与运行时守卫），但出网代理仍散落在各 Connector 的硬编码默认值、专有环境变量、CLI 参数与配置文件中。桌面端只在启动托管进程时注入静态环境变量，无法热更新，也无法覆盖被复用的外部服务与期权采集进程；前端没有配置入口，Parity 与排障都不成立。

## 决策

1. **控制面与数据面分离**：代理配置不进入 `protocol/v2/protocol.schema.json`、`probe` 或 `SourceCapabilities`。新增 `protocol/v2/connector.schema.json`，由同一生成器产出 TS / Go / Python 类型与守卫；端点为 `GET/PUT /api/v2/connector/network` 与 `POST /api/v2/connector/network/test`，复用 v2 envelope。
2. **连接对象拥有配置**：Connector 在自己的数据目录原子写入 `network.json`，在进程内替换网络快照并重建上游连接；前端与 Electron 主进程都不持有代理状态。桌面端不再注入代理环境变量或模板，只负责进程生命周期。
3. **显式三态与无预置代理**：`ConnectorNetworkConfig` 是按 `mode` 判别的联合：`direct`、`environment`（标准 `HTTP_PROXY`/`HTTPS_PROXY`/`NO_PROXY` 语义）、`manual`（`http`/`socks5` 端点）。缺省为 `direct`；发行版不预置地址与端口；`manual` 失败不回退直连。配置文件缺省时构造为 `direct`（直连）；`environment` 仅在显式选择时生效。
4. **全出站通道走同一工厂**：Connector 的 REST、SSE、WebSocket、归档下载都从当前网络快照构造传输；`PUT` 校验、落盘并热应用，`test` 使用候选草稿访问真实上游只读端点并按 `proxy-connect` / `proxy-handshake` / `upstream` 报告失败阶段。
5. **单一入口与 Connector 唯一事实来源**：前端数据层的 `ConnectorNetworkClient` 按连接有效 `baseUrl` 调用控制面，由 Host 注入 fetch；代理配置只在 Connector 的 `network.json` 中持久化，前端不读写 localStorage 或缓存副本。数据源管理面板为有 Connector 端点的连接渲染折叠式代理面板，默认折叠且折叠状态不持久化；首次展开才读取控制面，请求未返回时不渲染加载中间态、成功直接显示已保存配置，404 显式区分“不提供代理设置”，传输未拿到响应（`CONNECTOR_UNREACHABLE`）时保持展开并显示中性“连接器未连接”与重试、不报“代理设置不可用”，其他失败保留错误与重试；折叠只由用户操作控制。保存成功后 Connector 热应用并刷新该连接下 Provider 的健康状态。
6. **控制面安全**：控制端点只接受 loopback 请求，不纳入公开演示页的 CORS 白名单。
7. **期权服务双进程**：`serve` 暴露控制接口并持有 `network.json`，`collect-options` 每轮采集显式读取同一配置；两侧共用同一份网络配置与 HTTP 传输模块。

## 影响

- 旧代理入口（`BINANCE_PROXY`、`KCQ_PROXY_*`、`--proxy`、`config/proxy.json`、`collector.env` 代理项、启动脚本注入）一次性移除，不保留兼容读取。
- 需要 HTTP 出站代理的 Connector（Binance、BaoStock/TradingView、THS、OptionData）实现同一控制面契约与错误语义；纯本地或原始 TCP 连接器（GoTDX、MT5）不提供该接口，前端按“无 Connector 端点不展示”/404 显式区分。远程部署若确需管理接口，必须显式开启鉴权，不在默认暴露范围。
- 共享契约由协议 Schema 生成物约束；行为由各 Connector 的表驱动单测校验，目前没有跨仓库黑盒契约测试套件。
