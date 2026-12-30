# 实时流协议与连接恢复

## 协议

实时链路只有一套：`data/stream` 模块的连接状态机、传输契约与 Schema 生成的帧协议。旧帧类型 `update / historical / invalidate` 不存在，不提供兼容。

### 帧

协议定义在 `protocol/v2/protocol.schema.json`，运行时 DTO 与守卫生成到 `packages/core/src/data/provider/protocol/generated.ts`；所有帧共用信封 `{ type, seq, ts }`，`seq` 是连接级单调序号，`ts` 是服务端毫秒时间。

| 帧 | 作用 | 身份/字段 |
|---|---|---|
| `hello` | 建连后回显订阅身份与快照条数 | `instruments`、`snapshotSize`，bars 连接可带 `period` / `adjustment` / `aggregation` |
| `snapshot` | 建连尾部快照，只补尾态，不承担历史恢复 | `instrumentId`、`bars` |
| `bar` | 单根更新 | `instrumentId`、`state: forming \| closed`、`bar` |
| `quote` | 报价 | `instrumentId`、`quote: { last, prevClose, timestamp }` |
| `status` | 市场状态 | `instrumentId`、`status: live \| market-closed \| no-data \| upstream-error`、可选 `detail` |
| `ping` | 心跳数据帧（不是 SSE 注释） | 无品种 |
| `error` | 流内错误 | `code`、`message`、`retryable`、可选 `instrumentId` |

约定：

- 通道只有 `bars` 与 `quotes`，路径为 `/api/v2/market-data/sources/{source}/stream` 与 `/quotes`；批量 `instruments` 查询参数用逗号分隔的 `instrumentId`。
- bars 订阅必须带 `period`、`adjustment`、`aggregation`，服务端不补默认值；缺少参数在订阅入口直接拒绝（`packages/core/src/data/stream/impl/protocol.ts`）。
- 帧解析完全复用生成守卫，非法帧按协议错误拒绝，不猜测字段。
- 不承诺逐帧续传：不使用 `id:` / `Last-Event-ID`，断线缺口由 HTTP 历史重拉补齐。
- `hello` / `ping` 只刷新连接存活时间；`error` 帧按 `retryable` 结束当前连接；`status.upstream-error` 只上浮为数据错误，市场开闭状态由会话层提供。
- 品种级帧只投递给匹配 `instrumentId` 的订阅者；未订阅品种的帧被忽略。

## 连接

状态集合：`stopped / connecting / online / backing-off`。`closed` 事件进入 `stopped`（不可重试）或 `backing-off`（可重试），并携带原因；`opened` 携带 `reconnected`。

- 状态机是纯迁移函数（`packages/core/src/data/stream/impl/machine.ts`），副作用由驱动层 `connection.ts` 唯一执行。
- 传输是一次性对象：`open()` 只调用一次，同步失败通过抛出上报；`open()` 成功后的回调由连接持有。`close()` 是所有者主动取消，幂等且静默，不触发 `onClose`；`onClose` 只表示传输自身失败或远端结束，每条传输最多一次。
- 租约隔离：每次建流创建独立租约 token；只有当前租约的回调进入状态机。关闭前先失活租约再 `close()`，同步回调与跨代迟到回调都不能污染当前连接。
- 失败清理：`createTransport` 或 `open()` 同步抛错且仍持有传输时，先释放租约并关闭传输，再进入可重试重连；不能只靠租约失效掩盖资源泄漏。
- 状态机：
  - 首条订阅触发连接；同一连接内订阅集合变化在微任务合并后以 `force` 重建连接（关闭当前传输并重新打开）。
  - 可重试 close 进入 `backing-off` 并按退避计时；不可重试 close 进入 `stopped`。
  - `resume` 只在 `backing-off` 立即重试，在线或连接中是 no-op。
- 退避：`1s` 起指数增长、`30s` 封顶、full jitter（区间 `[delay/2, delay]`）；连接稳定存活 `30s` 后下一次断开才清零失败计数。
- 存活：服务端每 `15s` 发送 `ping`；连续 `45s`（3×）无任何帧判定僵死；看门狗每 `5s` 做一次墙钟比较。心跳与看门狗参数在 `policy.ts`。
- 页面唤醒：`visibilitychange`（重新可见）/ `pageshow` / `online` 由浏览器宿主（`createPersistedMarketDataHost`）为监听器接到 `stream.resume()`；Core 不感知窗口事件。系统睡眠期间浏览器不派发事件，醒来靠逾期看门狗或退避定时器补跑。
- 注册表（`registry.ts`）：连接键为 `quotes -> source|quotes`、`bars -> source|period|aggregation|adjustment`；只做键映射与引用计数，首条订阅建连、最后一条离开销毁连接并调用 `onEmpty`；不持有重连策略。

## 数据补偿

- `opened { reconnected: true }` 是唯一的重连补偿信号（首次连接不触发重拉）。
- 服务收到重连信号后调用 `resync()`（`packages/core/src/data/service/impl/createMarketDataService.ts`）：
  1. 取当前缓冲尾部时间戳作为衔接目标，从 HTTP 历史接口拉最近 `initialBars` 页；若该页最早时间仍晚于旧尾部，则按 `beforeTimestamp` 继续向前分页，直到覆盖旧尾部。
  2. 期间到达的实时帧先排队；补齐完成后把新历史合并到旧缓冲（保留早于新历史起点的既有历史），再按顺序重放排队帧。整个补历史期间不把增量直接接到旧尾部。
  3. 若历史耗尽或游标无法覆盖旧尾部，显式报错并丢弃该轮排队帧；缓冲只在完整页到达后替换，失败时保留旧窗口与错误状态。
- 建连清错：`opened` 仅在缓冲已有 K 线时清除断流/连接错误；空缓冲上仍保留首屏历史失败原因，直到实际快照或实时柱写入成功（`write`）才清除。
- `status.upstream-error` 写入数据错误但不关闭连接；`lost` / `stopped` 事件写入对应连接错误。
- 流内 `snapshot`/`bar` 通过 `KLineBuffer.applyRealtimeBars` 写入；早于可修订尾部窗口的陈旧帧被拒绝。

## 参数

| 参数 | 值 |
|---|---|
| 心跳间隔 | 15s |
| 存活阈值 | 45s（3× 心跳） |
| 看门狗间隔 | 5s |
| 退避 | 1s → 30s，full jitter |
| 稳定期 | 30s |

## 代码与验证

- 协议与 URL：`packages/core/src/data/stream/impl/protocol.ts`
- 连接驱动与状态机：`packages/core/src/data/stream/impl/connection.ts`、`machine.ts`、`policy.ts`
- 连接注册表：`packages/core/src/data/stream/impl/registry.ts`
- 服务侧订阅与补偿：`packages/core/src/data/service/impl/createMarketDataService.ts`
- 测试：`packages/core/src/data/stream/__tests__/stream.test.ts`
