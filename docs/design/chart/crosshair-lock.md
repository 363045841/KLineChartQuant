# 锁定垂直光标

右键菜单「锁定垂直光标」把十字线所在的逻辑槽位固定为一条独立竖线，不再跟随鼠标；再次选择解除。鼠标侧只保留水平线，避免同时出现两条竖线。

## 状态与投影

- **锁的是时间，槽位只是入口**：`CrosshairLock` 只保存 `{ timestamp, intervalMs }`（定义在 `engine/state/interactionState.ts`）。`intervalMs` 是锁定当时序列的常规槽距，用于判断目标周期比锁定周期更粗还是更细；屏幕坐标不写回状态，每帧现算。
- **未来槽位同样可锁**：`InteractionController.lockCrosshairAt(index)` 对已有 K 线直接取 `data[index].timestamp`，没有时用 `createSeriesTimeProjection(data).logicalToTime(index)` 按常规槽距外推时间；负槽位、空序列或无法推算时间时返回 `false`。时间戳让锁定在缩放、平移、数据前插与周期切换后保持稳定。
- **跨周期映射复用绘图的时间投影**：`resolveLockedCrosshair(lock, coordinates)`（`engine/renderers/crosshair/impl/resolveLockedCrosshair.ts`）先经 `FrameCoordinates.timeToLogical` 得到连续槽位，再按周期粗细取整：目标周期更细取 `ceil`（该桶第一根），更粗取 `floor`（包含该时间的桶），同周期或缺少槽距取 `round`。随后必须通过 `coversLockedTime` 校验目标 Bar 的时间范围真正覆盖锁定时间，否则返回 `null` 不绘制；未来时间由同一外推规则覆盖，不受目标序列长度限制。
- **状态归属**：锁定字段位于现有 `interaction` 子状态的 `crosshairLock`，不新增第二份十字线状态。它不属于瞬时交互：`InteractionController.reset()` 与状态层 `reset()` 都不清空（`clearTransientSignals` 不包含它），只有显式解锁与状态层 `dispose()` 清除。
- **公开入口**：`ChartController.lockCrosshairAt(index)` / `unlockCrosshair()` 转发到 `Chart.interaction`；锁定状态经 `interactionState.crosshairLock` 暴露，菜单只桥接布尔值。

## 渲染

- `ChartRenderer.renderCrosshair` 每帧用首个 Pane 的 `FrameCoordinates` 解析锁定槽位，把 `x` 作为 `lockedX` 传给 `CrosshairOverlay.paint`；时间轴标签复用同一份 `lockedCrosshair` 结果，保证标签与竖线同一条。
- 锁定时只画锁定竖线；鼠标水平线仍跟随指针，空隙以锁定竖线为交点。鼠标离开后只保留锁定竖线。
- `overlayContentVersion` 包含 `interaction.crosshairLock`，锁定/解锁触发覆盖层重绘。

## 边界

- 不写入布局文档或模板，属于运行时视图状态。
- 切换品种或周期后若目标周期覆盖不到该时间（例如过去的数据缺口），锁线隐藏；未来时间按常规槽距外推显示；不自动解除，切回后恢复。
- 打开菜单时十字线仍有效，但指针移入菜单会 `pointerleave`，因此锁定与复制价格一样在 `contextmenu` 打开瞬间快照 `crosshairIndex`。
- `lockCrosshairAt` 对负槽位、空序列或无法推算时间不建立锁定并返回 `false`。
