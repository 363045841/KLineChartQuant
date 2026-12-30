# 编辑器直接运行与图表计算

编辑器的“运行”把当前草稿交给 `ScriptService.run()` 临时执行，不保存文档、不注册指标。`ScriptService.run({ logId, source, trusted, bars, market })` 使用独立编译句柄准备临时运行态、执行一次并在 `finally` 释放句柄；同一 `logId` 的日志在运行前清空。

## 共享行情与通道

- 调试执行通过 `ChartController.withIndicatorData(compute)` 捕获当前图表行情快照与 `IndicatorMarketContext`，再用同一条计算路径的 `bar` 转换执行脚本。
- `withIndicatorData` 从 `ChartDataManager` 的当前序列构造 `IndicatorMarketContext`，上下文内的 `loadBars` 经 `MarketDataService.read` / `readSymbol` 按需分页，与图表指标共享行情缓存与 `supportedBarPeriods` / `optionFor` 能力解析；临时计算在回调结束后清理上下文，不保留额外行情租约。
- 跨周期 Request 的准备与执行与正式指标共用 `prepareScriptMarketData` / Worker `requests` + `run` 流程；Bar 转换与对齐只实现一份。

## 输出与身份

- 输出由 `ScriptService.log` 管理：调试输出按 `${marketModelId}:${tabId}`（会话 + 标签身份）订阅；图表指标按定义 ID 订阅。切换标签或运行后当前标签的输出重新订阅对应键。
- “添加到图表”复用编辑会话的保存事务：先持久化草稿（新建 `create` 或按草稿 `revision` 执行 `update`），提交成功后调用 `chart.addIndicator(document.id)`；若该定义已在图表指标列表中则不再重复创建副图。
- 运行/添加的忙碌状态由 `useScriptEditor.executing` 统一维护；失败写入当前标签的 `executionError`，编辑源码后清空。已有保存错误另行显示在问题面板。
- 库脚本不能直接运行或添加，需由消费它的指标触发调试/计算；调试运行允许指标与警报脚本，“添加到图表”只允许指标脚本。
- 独立窗口只发送草稿与命令（`run` / `add-to-chart` / `save` 等），执行始终归图表宿主进程/主页面所有。
