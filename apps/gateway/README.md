# klinechart-gateway

用 Go 编写的统一行情网关：前端只连接一个 HTTP 入口，网关按 `sourceId` 把 V2 协议请求路由到对应 Connector，并统一处理 CORS、配置、地址与端口、网络控制面。

## 启动

```bash
go -C apps/gateway run ./cmd/gateway
go -C apps/gateway run ./cmd/gateway --config ../../data/gateway.json --port 8099
```

默认监听 `http://127.0.0.1:8099`，`pnpm dev` / `pnpm connector` 会自动启动。

## 协议

- 直接依赖 `protocol/generated/go`，和前端 TS、Python Connector 共用 `protocol/v2/*.schema.json` 这一份唯一契约。
- 行情数据面：`/api/v2/market-data/**`
  - 路径 `/sources/:sourceId/...` 或 JSON body 的 `sourceId` 决定目标 Connector。
  - 原样透传请求体、V2 envelope、错误码与 SSE。
  - `instrumentTypes` 等查询条件不会被网关改写。
- 网关控制面：
  - `GET/PUT /api/v2/gateway/config`：读写 Connector 地址、自定义端口与网关端口。
  - `GET/PUT /api/v2/connector/network`：复用 V2 `ConnectorNetworkConfig` 契约，保存并同步到 Connector。
  - `POST /api/v2/connector/network/test`。

## 测试

```bash
go -C apps/gateway test ./...
go -C apps/gateway vet ./...
```
