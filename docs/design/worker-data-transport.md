# Worker 数据所有权与二进制通信

## 依据与范围

实际 Chrome 原生采样已将大块分配解析到 DedicatedWorker.postMessage、
DedicatedWorkerGlobalScope.postMessage 与 ValueSerializer.ExpandBuffer。
本次重构消除行情全量对象和绘图大数组的逐次结构化克隆，不宣称覆盖全部进程占用。

## 输入

输入基线归**脚本会话**所有，不归物理线程或池槽位所有。

- 宿主侧每个线程为每个脚本维护一条运行记录：编译租约、`trusted`、`installed`、
  `applied` 以及上一轮输出序列和绘图增量。
- Worker 侧只有一张 `sessions: Map<id, ScriptSession>`，每个会话持有
  `script` 与独占的 `ScriptInputState`（主序列和跨周期快照）。
- `install` 创建或整体替换会话，旧脚本和旧输入一起丢弃；`release` 删除会话 key；
  线程销毁释放该线程全部会话。不存在独立于会话的手动输入清理。

宿主根据数据层给出的 `change` 决定整帧或增量；`reset` 时主序列和全部快照整帧重发。
同一协议支持末根更新、追加、历史修正、补历史、截断和清空；closed 的缺省、
显式 undefined、false、true 均保真。`run` 未携带 `context` 时保留已有跨周期快照，
直到会话释放或下一次携带 `context` 时更新/移除。

Worker 在任何写入前先校验主序列与全部快照补丁的形状和当前长度，校验通过后才原地写入；
校验失败直接返回协议错误且不修改已有状态。宿主只有在完整收到并解包成功后才推进
`applied`；任一步失败都清空 `applied`，下一轮自动整帧重建，避免在可能已变化的
Worker 序列上继续发增量。调用方行情不转移，专用通信块通过 transfer list 转移。
不保留跨周期序列的历史版本，也不建立无界 buffer 池。

## 错误与生命周期

- 脚本错误（编译、运行、Plot 与请求求值异常）以结构化字段回传并还原为宿主侧错误；
  清空 `applied`，保留已安装会话，日志记为脚本日志。
- 协议错误（未知会话、非法补丁、请求或响应类型不匹配、响应无法解包）抛出
  `ScriptWorkerProtocolError`（错误码集中在 `errors.ts`，append-only）；宿主终止当前线程，
  池清除该槽位脚本归属并重建线程，不作为脚本错误记录日志。
- 线程/传输故障使用 `ScriptThreadFailure`：拒绝全部 pending、释放编译租约和运行记录、
  终止线程，池重置槽位后后续任务重新创建线程。
- 取消返回 `AbortError`：排队任务直接移除，执行中任务取消并重置所在槽位，不复用半执行线程。

## 输出

数值点、OHLC、逐点颜色索引、fill 颜色、drawing ID/层次与锚点使用一个数值块。
颜色与重复锚点 ID 使用响应内字符串字典；PVP 矩形共同的声明与样式只传一次。
复杂自定义 params/labels 保留既有可克隆语义，不用 JSON.stringify 替代对象通信。
接收端恢复公开 IndicatorSeries，保留空值、字段缺省、字符串时间和可选字段。
复用传输声明时为每个 drawing 恢复独立可变对象，避免图形之间共享样式产生串改。
不缓存历史结果、不建立无界 buffer 池；响应处理完成后通信块即失去协议引用。

## 验收

codec 测试使用实际 structuredClone transfer，验证通信块 detach、调用方数据不变、
输入各种历史变化与跨周期移除/保留、补丁校验失败不修改状态、实际脚本结果往返以及
drawing 样式隔离。Node 线程桥接与发布产物验收都传递 transfer list，禁止以普通复制替代
实际转移。真实线程回归覆盖同线程多脚本不同长度序列隔离、脚本失败后整帧重建、
协议错误重建槽位、取消和释放语义。进程内存下降量仍需相同真实 BTCUSDT 配置的
前后 trace 验证。
