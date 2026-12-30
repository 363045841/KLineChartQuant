# 统一行情网关

`apps/gateway` 是 Go 编写的行情网关服务，默认监听 `http://127.0.0.1:8099`，作为前端消费行情的单一 HTTP 入口。

## 协议与 SSOT

- 网关直接依赖 `protocol/generated/go`，与前端 TypeScript 契约、Python Connector 契约同源于 `protocol/v2/*.schema.json`，不维护第二份 V2 类型。
- 数据面 `/api/v2/market-data/**` 按路径 `/sources/:sourceId/...` 或 JSON body 的 `sourceId` 路由到对应 Connector。
- 网关原样转发请求体、V2 envelope、错误码和 SSE 流；不在网关复制 Connector 的行情语义。
- 缺失或未注册的 `sourceId` 显式返回错误，不回退到其它 Connector。

## 配置与网络控制面

- `data/gateway.json` 由网关原子持久化，承载网关端口、Connector 的 `baseUrl`（含自定义端口与源映射）以及网络配置。
- `GET/PUT /api/v2/gateway/config` 读写完整网关配置。
- `GET/PUT /api/v2/connector/network` 复用 V2 `ConnectorNetworkConfig` 契约；保存后把同一配置同步到各 Connector 的网络控制面。
- `POST /api/v2/connector/network/test` 兼容 Connector 网络测试入口。

## CORS

- 网关响应统一在一个出口写入 CORS 头，覆盖预检、代理成功响应、代理错误响应和控制面响应。
- 预检回显并校验 `Access-Control-Request-Headers`，不单独维护协议自定义头白名单，避免与前端协议头契约漂移。
