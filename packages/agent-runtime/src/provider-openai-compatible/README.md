# OpenAI-compatible Provider

此模块把支持 OpenAI Completions API 的第三方模型服务接入 Agent Runtime。它负责模型目录读取、统一的请求失败分类、脱敏诊断，以及把宿主投影出的已选模型设置转换为 Pi 的流式运行计划。

## 入口

`createOpenAiCompatibleRuntimeSupport(options)` 返回：

- `catalog.listModels` 请求 `${baseUrl}/models` 并返回归一后的目录模型（保留 Provider 显式声明的输入模态，未声明则缺省）；目录不缓存，每次调用都现取。
- `createPlan` 使用宿主投影出的 `OpenAiCompatibleProviderSettings` 创建 Pi 流式运行计划。
- `options.runtime` 必须声明为 `browser` 或 `node`，用于区分浏览器的 CORS 限制与 Node/桌面端的真实网络失败。
- `options.diagnostics` 接收脱敏后的请求生命周期记录，由宿主注入；写入异常不会改变请求结果。

连接、凭据与模型集合都由宿主设置文档负责；这里只读取 `credentials.read` 与 `settings.read`，不写任何配置。

## 宿主职责

创建运行时时必须注入以下只读实现：

- `ProviderCredentialStore`：读取当前 API Key；写入与清除由连接命令落在设置文档上。
- `ProviderSettingsStore`：读取宿主投影出的 `OpenAiCompatibleProviderSettings`。
- `ProviderRuntime`：宿主运行环境。

模块提供的 `InMemoryProviderCredentialStore` 与 `InMemoryProviderSettingsStore` 仅适用于测试或不需要持久化的场景。读取接收可选 `AbortSignal`，实现必须在 I/O 前检查取消状态。

## 失败分类

所有请求失败先进入 `failure.ts` 的结构化 `ProviderFailure`，再由 `providerFailureError` 唯一投影为 `AgentRuntimeError`：

- HTTP 状态码保留上游可展示的 message、code 与 metadata.raw。
- 超时、调用方取消、响应格式错误各自有独立错误码与建议。
- 浏览器传输失败如实提示“网络不可达或当前页面来源未被允许（CORS）”；Node/桌面端按真实网络失败提示检查网络、代理与 Base URL。
- 传输失败保留原始 `cause`，不再改写 `error.message`，也不再依赖上游错误文案正则分类。

## HTTP 行为

`requestProviderJson` 统一处理模型目录等 JSON 请求：

- 默认单次请求超时为 30 秒。
- 默认不自动重试；显式配置 `maxRetries` 时仅重试 `429` 与 `5xx` 响应。
- `Retry-After` 同时支持秒数和 HTTP 日期，等待受 `maxRetryDelayMs` 限制。
- URL 会移除用户名、密码、查询参数和片段后才交给 `diagnostics`。
- 非 JSON 响应归类为 `PROVIDER_MALFORMED_RESPONSE`，诊断仅记录字节数和内容形态，不记录响应正文。

流式请求由 Pi 发起，统一经过 `createStreamFetch`：合并附加请求头、采集脱敏诊断，并只包装非取消的传输失败；取消原因原样保留给 Pi。

## 配置约束

`baseUrl` 必须是 HTTP 或 HTTPS 地址，不能包含用户名、密码、查询参数或片段。运行计划只使用宿主文档投影出的已选模型设置；选中模型不在模型集合中时投影为空，运行会以 `PROVIDER_NOT_CONFIGURED` 拒绝。

不要将 API Key、未经脱敏的请求 URL、Authorization 头或原始 Provider 响应写入日志、诊断回调或持久化设置。
