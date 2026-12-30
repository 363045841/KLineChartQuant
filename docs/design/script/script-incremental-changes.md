# 脚本增量执行

## 契约

行情变化由数据层显式描述为 `ComputeChange`（`packages/plot-contracts/src/compute.ts`）：

```ts
type DataChangeKind = 'append' | 'update' | 'replace' | 'reset'

interface ComputeChange {
  kind: DataChangeKind
  /** 首个受影响下标 */
  start: number
  /** 序列修订号，单调递增 */
  revision: number
}
```

- `append`：尾部追加，从旧长度开始重算。
- `update`：已有 bar 被修订，`start` 起的结果失效；长度可能不变。
- `replace`：从 `start` 起整体替换（历史回补、前置插入），之后下标失效。
- `reset`：整体替换，旧下标全部失效。
- 变化没有 `end`：变化之后的 bar 即使自身未变也可能依赖变化段，统一重放到末尾。
- `revision` 是单调序号；当前运行态复位以 `kind/start`、已确认应用长度与检查点是否存在为准，不要求修订号连续（合并窗口可能跳号，见 `worker/impl/fullFrame.ts`），也不因跳号强制整帧重建。

## 执行会话

实现见 `packages/script/src/execution/session/impl/createScriptExecutionSession.ts`：

- `append`：有可用回滚点且运行时未重建时从 `change.start` 继续；运行时刚重建则从 0 整段重放并整体替换输出。
- `update` 且只动末根（`start === bars.length - 1`）且存在回滚点：回滚到末根之前的检查点，重跑末根。
- 其他情况（历史修正、前置插入、`replace`/`reset`、参数/品种变化、上次失败后的恢复）：销毁并重建运行时，从 0 整段重放。
- 跨周期 Request 使用独立运行态与对齐器：`append` 从追加点继续；仅末根 `update` 回滚并重算末根；其他变化重建目标运行态并对齐受影响尾部。
- 检查点包含派生序列缓存下标、绘图对象身份、库检查点与 `state()` 状态；库完成期提交的检查点包含已完成绘图，作为下一次末根更新的回滚点。
- 跨 bar 可变状态必须通过 `state(initial)` 或声明了 `checkpoint`/`rollback` 的库登记；顶层普通 `let`/`var` 不参与检查点恢复。

## 传输

- 入参：只发送 `[change.start, bars.length)` 的数值块（`worker/transport/impl/input.ts`）；`reset`/`replace` 或 Worker 未确认过基线、补丁基点越过 `applied` 时宿主改发整帧，Worker 校验主序列与全部快照补丁形状后才原地写入。修订号跳号本身不触发整帧。
- 出参：指标 Plot 按 `change.start` 只发尾部点，消费端合并保留未变化前缀；绘图按 id 增量（`reset` / `upsert` / `remove`）。
- 请求快照：宿主读取 API 不携带变化；`prepareScriptMarketData` 比较相邻目标快照，只在追加（前缀一致）或等长变化时给出 `append`/`update`，长度缩短、前置插入或前缀变化按 `reset` 处理。

## 线程归属

- 执行句柄（`worker.prepare` 产生的 handle）准备成功后归属一条执行线程；之后所有运行落在该线程以保持运行态连续。
- 线程失效时脚本失去槽位归属，下一次运行重新安装；池按各槽位归属的脚本数量分配无归属任务，不按任务轻重调度。
- Worker 失败直接报错并重置槽位，不切换到主线程执行。

## 非目标

- 不做任意区间的传输增量；历史变化一律整帧替换。
- 不做编译期依赖推断；`stateless / stateful`、lookback 与 `replayOnUpdate` 不属于当前契约。
