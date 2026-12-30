# 序列视口记忆

## 契约

K 线视图的可见区间按序列键保存在 `ChartStateKernel.viewMemory`（`SeriesViewportMemory`，`engine/viewport/viewMemory/`）。快照结构只有时间范围：

```ts
interface SeriesViewportSnapshot {
  readonly fromTime: number  // 可见区左缘首根 K 线时间
  readonly toTime: number    // 可见区右缘末根 K 线时间
}
```

- 序列键 `seriesViewportKey(spec)` 为 `instrument.id + ':' + (period ?? DEFAULT_KLINE_PERIOD)`；复权不区分键（共享同一序列视图）；分时周期不产生快照（`captureViewFor` 跳过分时）。
- `TimeShareSlotWidth`/缩放等级不进入快照：缩放与槽位由当前导航重新投影；分时/五日不保存视口快照。
- `visibleTimeRange(snapshot, bars)` 从当前投影的 `viewportWidth / grid.step / scroll` 计算实际覆盖的槽位范围，再用 `captureRange` 钳制到已加载 K 线，返回首尾时间；没有可见数据时返回 `null`。

## 保存与恢复

- 切换非同一序列前、导出布局前由 `Chart` 调用 `captureCurrentView()` / `ChartTimeNavigation.save(spec)` 写入当前快照；`SeriesViewportMemory` 最多保留 200 条，按最近写入淘汰最早条目，无响应式订阅。
- 布局文档 `viewport` 字段持有 `seriesViewportKey → SeriesViewportSnapshot` 映射；`kernel.exportLayout()` 导出内存快照，`applyLayout` 时 `ChartMarketCommands` 在提交状态中 `importMap(layout.viewport ?? {})` 整表替换内存视图（文档未携带视口视为空表）。
- 恢复序列时 `ChartMarketCommands` 优先读取布局文档的 `viewport[key]`，否则读取当前 `viewMemory`；先 `ensureCoverageFrom(saved.fromTime)` 补齐历史，数据覆盖 `[fromTime, toTime]` 时调用时间窗口导航 `frameTimeRange`（`ChartTimeNavigation.frame`）定位，`fromTime/toTime` 之外的历史不足则返回 false（无数据错误时记录“已保存的视口超出可用历史范围”），随后非分时视图回退到初始最新端。
- 布局切换/自动保存返回的视口数据不改变当前导航，除非由恢复路径应用；导入时校验有限数值且 `toTime >= fromTime`，非法条目跳过。

## 所有权边界

- 数据服务/Buffer 不读写视口：快照由 `Chart`、`ChartMarketCommands` 与布局模块存取；视口状态模块只负责导航与投影。
- `SeriesViewportMemory` 只是纯键值仓库，不操作 DOM 或网络，不保存像素偏移、锚点槽位偏移或几何换算结果。
