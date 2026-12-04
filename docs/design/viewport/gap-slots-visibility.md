# 显示空档（缺口槽位）

## 结论

图表设置新增外观分组的布尔项 `showGapSlots`（标签「显示空档」，默认关闭）。关闭时空档不占额外槽位（与 TradingView 默认一致）；开启时单次缺口最多占两槽，即相邻两根真实 K 线之间留出一根空槽。切换只改变横向槽位映射，不重建行情、不改数据索引。

## 槽位上限是投影输入

`resolveBarSlotPrefix(data, maxGapSlots)` 与 `resolveBarSlots(data, maxGapSlots)` 的第二参数是单次缺口槽位上限，默认 `MAX_GAP_SLOTS = 1`。设置层用同一个映射函数产出上限：

- `showGapSlots = false` → `MAX_GAP_SLOTS`（1）
- `showGapSlots = true` → `VISIBLE_GAP_SLOTS`（2）

上限随 `viewportGeometry$` 进入 `ScaleXInput`，由 `ScaleXSnapshot.slots.maxGapSlots` 带到所有消费者。时间投影、时间轴刻度与十字线锁定的插值必须使用同一上限，否则刻度与中心点会分属两套坐标；它们都从帧快照的 `slots.maxGapSlots` 取值，不各自读设置。

缓存按「数据快照 × 上限」分键，同一份数据可同时保留隐藏与显示两套映射；数据首尾时间或长度变化时整体失效。

## 导航与命中

槽位仍是横轴唯一坐标，数据索引只在读取真实行情时出现。三类入口的换算规则：

- 可见时间区间：先由滚动量反推槽位窗口，再用 `indexAtOrAfterSlot` / `indexAtOrBeforeSlot` 换成数据索引；缺口区不会伪造出不存在的 bar。
- 时间窗口预置：窗口首尾换算成槽位后求 `startSlot` 与 `slotCount`，缺口留白计入窗口宽度，`anchorSlot` 始终落在真实 bar 的槽位边界。
- 指针命中：`indexAtWorld` 先把世界坐标吸附到整数槽位，再由 `nearestIndexAtSlot` 换成最近的真实 bar 索引；空白槽位只会吸附到两侧真实 bar，不会返回空白位置。

## 视觉不变性

关闭档位时上限为 1，前缀和与既有实现逐项相同，因此默认渲染逐像素不变；日线及以上周期不参与缺口留白，开关对它们无视觉影响。

## 验证

`src/engine/viewport`、`src/engine/coordinates`、`src/engine/scale` 覆盖关闭/开启两档的槽位映射、窗口导航与指针吸附；`state/__tests__/viewportGeometry.test.ts` 覆盖设置切换后的重新投影。
