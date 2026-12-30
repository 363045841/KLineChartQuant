# Agent 网络搜索：多提供商注册与来源切换

## 结论

网络搜索由一套共享抽象层承接，内置 6 个提供商：Exa、Firecrawl、Parallel、Tavily、TinyFish、DeepSeek。
每个提供商通过注册描述符声明元数据、是否需要 API Key 与运行时工厂；宿主设置持久化“当前搜索来源”，
`web_search` 工具只接受 `query` 与 `limit`，模型不自行选择提供商。

- 前 5 个提供商支持免密钥运行，保存 API Key 后走各自的带 Key 通道。
- DeepSeek 走官方 Search API（`POST https://api.deepseek.com/v1/tools/search`），必须保存独立 API Key，
  按成功请求次数计费；不与模型 Provider 凭据耦合。
- 来源选择只有两种：`{ kind: 'any' }`（任意提供商）与 `{ kind: 'provider', providerId }`（指定提供商）。
  “关闭网络搜索”继续由 `disabledTools` 里的 `web_search` 工具开关承担，不新增重复状态。

## 注册与凭据

- `packages/agent-runtime/src/search/web-search-providers.ts` 持有唯一注册表 `WEB_SEARCH_PROVIDERS`；
  设置校验、快照投影、运行时选择与迁移都只读这份定义。
- `WebSearchProviderDescriptor` 声明 `id`、`name`、`apiKeyUrl`、`apiKeyRequired` 与 `create(options)`；
  每个提供商实现位于 `search/impl/*-web-search-provider.ts`。
- 设置文档 `webSearchProviders` 只保存已配置提供商的 `{ id, apiKey }`，密钥不出宿主；
  `WebSearchProviderView` 只暴露 `apiKeyRequired` 与 `apiKeyConfigured`，UI 据此派生可用性。
- 版本 7 起设置文档记录 `webSearchSelection` 与 `webSearchProviders`。v3（以及经 v3 的 v1/v2）
  迁移把旧 `exaApiKey` 保存为 Exa 凭据并把来源固定为 `{ kind: 'provider', providerId: 'exa' }`；
  没有旧 Key 时也固定 Exa（Exa 免密钥可用）。新装用户默认 `{ kind: 'any' }`。

## 传输与解析

- 共享 HTTP 传输层 `web-search-http.ts` 统一 25 秒超时、调用方取消、256KB 响应上限、HTTP 状态映射与 JSON 解析。
- 共享 MCP 层 `web-search-mcp.ts` 负责 JSON-RPC/SSE 解析、`isError` 工具错误与 `initialize` 会话握手。
- Exa：`https://mcp.exa.ai/mcp`，工具 `web_search_exa`，Key 通过 `exaApiKey` 查询参数传递；解析文本结果块。
- Firecrawl：`https://mcp.firecrawl.dev/v2/mcp`，工具 `firecrawl_search`，Key 走 `Authorization: Bearer`；解析文本内嵌 JSON。
- Parallel：`https://search.parallel.ai/mcp`，工具 `web_search`，Key 走 `Authorization: Bearer`；读取 `structuredContent.results`。
- Tavily：`POST https://api.tavily.com/search`，无 Key 时发送 `X-Tavily-Access-Mode: keyless`，有 Key 用 Bearer。
- TinyFish：`https://agent.tinyfish.ai/mcp`，工具 `search`；免密钥直接调用，带 Key 时先 `initialize` 获取
  `Mcp-Session-Id` 并使用 `X-API-Key`。
- DeepSeek：官方 Search API，`type: 'text'`，`need_content: false`，结果摘要优先使用 `summary`。

## 来源选择与故障转移

`WebSearchService` 实现 `WebSearchProvider` 契约，运行时读取宿主最新配置：

- 固定选择：只调用指定提供商；未配置必需 Key 时显式报 `PROVIDER_NOT_CONFIGURED`，不回退到其他提供商。
- 任意提供商：在全部可用提供商中随机选择初值，并在会话内记住最近一次成功的提供商；
  资源类错误会冷却当前提供商后切换下一个未尝试的候选。
- 冷却时间：`PROVIDER_RATE_LIMITED` 60 秒，`PROVIDER_QUOTA_EXCEEDED` 15 分钟；
  冷却与会话偏好仅保存在宿主内存，不写入设置文档，会话删除时清理该会话偏好。
- 鉴权/权限、超时、不可用、格式错误不触发切换，直接返回给调用方；
  所有可用提供商都在冷却或候选耗尽时返回最后一次失败。

## 错误分类

| 上游事实 | 错误码 | retryable | 说明 |
| --- | --- | --- | --- |
| 401 | `PROVIDER_AUTHENTICATION` | false | 不切换，提示替换或清除 Key |
| 403 | `PROVIDER_PERMISSION` | false | 不切换 |
| 429 / 限流文案 | `PROVIDER_RATE_LIMITED` | false | 任意提供商模式冷却 60 秒后切换 |
| 402 / 432 / 额度文案 | `PROVIDER_QUOTA_EXCEEDED` | false | 任意提供商模式冷却 15 分钟后切换（DeepSeek 余额不足同样适用） |
| 408 / 504 / 25 秒超时 | `PROVIDER_TIMEOUT` | true | 可重试，不切换 |
| 5xx / 网络中断 | `PROVIDER_UNAVAILABLE` | true | 可重试，不切换 |
| 其他 4xx / 无法归类工具错误 | `PROVIDER_ERROR` | false | 换查询再试 |
| 响应不可读或结构不符 | `PROVIDER_MALFORMED_RESPONSE` | false | 如实报失败，禁止编造结果 |
| 响应超限 | `PAYLOAD_TOO_LARGE` | false | 如实报失败 |
| 必需 Key 缺失 | `PROVIDER_NOT_CONFIGURED` | false | 固定选择或 DeepSeek 缺 Key 时显式失败 |

已知错误在工具层走 `toolFailureResult`；未知异常由外层运行时失败边界统一映射为 `INTERNAL_ERROR`。
所有工具共用同一个 `{"success":false,"failure":…,"stateChanged":false}` 信封。

## 已知限制

- DeepSeek Search API 是独立计费接口（每 1000 次成功请求 5 元，HTTP 200 且结果非空才计费）；只有模型服务端工具触发的搜索免费，
  客户端直接调用 Search API 会计费且要求账户有余额。
- Exa 官方要求免密钥走 IPv4 直连，代理或 IPv6 链路可能返回 403；保存 Key 可绕过该限制。
- Exa 免费额度较低，并发搜索会直接 429；任意提供商模式会自动切换，固定 Exa 模式则显式报错。
- 冷却时间使用固定值，不解析上游 `Retry-After`；冷却状态不跨刷新持久化。
