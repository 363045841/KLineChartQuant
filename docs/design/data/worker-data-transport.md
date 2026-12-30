# Worker 数据所有权与二进制通信

## 所有权

- 输入基线归**脚本会话**所有，不归物理线程或池槽位所有。
- 宿主侧每个执行线程为每个脚本维护运行记录：编译租约、`trusted`、`installed`、`applied`，以及上一轮输出序列和绘图增量（`packages/script/src/worker/impl/createScriptWorker.ts`）。
- Worker 侧只有一张 `sessions: Map<id, ScriptSession>`，每个会话独占一个 `ScriptSession`（`PreparedScript` 与 `ScriptInputState` 主序列及跨周期快照）。
- `install` 创建或整体替换会话，旧脚本和旧输入一起丢弃；`release` 删除会话并销毁运行态；线程销毁释放该线程全部会话。不存在独立于会话的输入清理接口。
- `prepare` 只读取声明并立即释放临时运行态，不安装会话；首次运行或请求求值前才发送 `install` 建立会话。
- 宿主按数据层给出的 `change` 决定整帧或增量；`reset` 时主序列和全部快照整帧重发。同一协议支持末根更新、追加、历史修正、补历史、截断和清空；`closed` 的缺省、显式 `undefined`、`false`、`true` 四种状态保真。未携带 `context` 的 `run` 保留已有跨周期快照，直到会话释放或下一次携带 `context` 时整体替换/移除。

## 输入编码与校验

- `Bar` 以 7 个 `Float64` 写成数值块：`time/open/high/low/close/volume/closed`；`closed` 用枚举值编码缺省、显式 `undefined`、`false`、`true`（`packages/script/src/worker/transport/impl/input.ts`）。
- 只打包 `[change.start, bars.length)`；`reset` 强制从 0 整帧。`needsFullFrame`（`impl/fullFrame.ts`）在尚未运行、`reset`/`replace`、或补丁基点超出已确认长度时改发全量；修订号跳号不单独触发复位。
- 宿主仅在主序列与全部快照补丁形状、长度与数值块长度都校验通过后才原地写入；校验失败返回协议错误且不修改已有状态。
- 宿主只有在完整收到并解包成功后推进 `applied`；任何失败都清空 `applied`，下一轮自动整帧重建，避免在可能已变化的 Worker 序列上继续发增量。
- 调用方行情不转移：写入专用 `Float64Array` 通信副本，通信块通过 transfer list 转移；空块不进入 transfer list。Worker 响应的 `series` 与 `drawingDelta.series` 数值块同样通过 transfer list 转移回宿主。
- 不保留跨周期序列的历史版本，也不建立无界 buffer 池。

## 输出编码

- 数值点、OHLC、逐点颜色索引、fill 颜色、drawing ID/层次与锚点使用一个数值块；响应内字符串字典承载颜色与重复锚点 ID；PVP 矩形共同的声明与样式按元数据键去重，只传一次（`transport/impl/series.ts`）。
- 复杂自定义 `params/labels` 保留可克隆语义，不用 `JSON.stringify` 替代对象通信。
- 接收端恢复公开 `IndicatorSeries`，保留空值、字段缺省、字符串时间与可选字段；复用传输声明时为每个 drawing 恢复独立可变对象，避免图形之间共享样式产生串改。
- 绘图以增量协议返回：`reset` 整体替换，否则按 id 合并 `upsert` 并应用 `remove`；未变化的绘图对象保留引用。
- 不缓存历史结果、不建立无界 buffer 池；响应处理完成后通信块即失去协议引用。

## 错误与生命周期

- 脚本错误（编译、运行、Plot 与请求求值异常）以结构化字段回传（名称、消息、栈、可选错误码 / `plotName` / `barIndex`）并还原为宿主侧错误；清空 `applied`，保留已安装会话，日志记为脚本日志。
- 协议错误（未知会话、非法补丁、请求或响应类型不匹配、响应无法解包）抛出 `ScriptWorkerProtocolError`，错误码集中在 `packages/script/src/errors.ts` 且 append-only；宿主终止当前线程，池清除该槽位脚本归属并重建线程，不作为脚本错误记录日志。
- 线程/传输故障使用 `ScriptThreadFailure`：拒绝全部 pending、释放编译租约与运行记录、终止线程；池重置槽位，后续任务重新创建线程并重新安装脚本。
- 取消返回 `AbortError`：排队任务直接移除；执行中任务取消并重置所在槽位，不复用半执行线程。
- 代码与测试：`packages/script/src/worker/`、`transport/`、`__tests__/transport.test.ts`、`__tests__/fullFrame.test.ts`、`__tests__/workerPool.test.ts`。
