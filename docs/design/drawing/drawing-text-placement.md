# 绘图文字统一摆放与标签垂直偏移

本文规定绘图文字/标签的摆放函数分工与 `offsetY` 偏移语义；不覆盖字体颜色/字号模型（见[文字颜色模型](./drawing-text-color.md)）。

## 统一布局模块

`geometry/impl/labelLayout.ts` 是绘图文字的唯一定位模块，绘制与命中共享同一份计算：

- `resolveLineLabelLayout`：线段/箭头 `labels`，按语义位置（起点/中点/终点）沿法线偏移（`LINE_LABEL_NORMAL_OFFSET = 6`），并给出可读旋转角与对齐；`lineLabelBaseline(side)` 根据上/下侧给出基线。
- `resolveAreaLabelLayout`：填充区域/轮廓 `labels`，按包围盒水平内缩（最多 6px）。
- `resolvePointLabelLayout`：独立标签（`label` 工具 / `label.new`），锚点叠加 `DrawingText.offsetY`（正数向上）。
- `resolveRectLabelLayout`：矩形 Box 正文，按四角与对齐/垂直对齐定位后叠加同一 `offsetY`。
- `resolveFibLabelLayout`：Fib 档位读数，贴水平线左/右端上方固定间距 `FIB_LABEL_GAP = 4`。
- `resolveAnchorCoordinateLayout`：Fib 选中态锚点坐标读数，右下优先并在贴边时翻向。
- `measureTextBlock` / `textBlockHeight` 提供统一文字块度量：宽度来自 `DrawingProjection.measureText`（帧快照用与绘制相同的 Canvas 字体实测，无 DOM 时使用同一确定性估算），高度由行数、字号与共享行距推导；命中与布局不各算一份。

## `offsetY`

- `DrawingText.offsetY?: number`：逻辑像素，正数向上，默认 `0`；只移动绘制位置，不改变锚点、命中范围与裁剪判断。
- 只有点标签与 Box 正文消费 `offsetY`；线/区域/档位标签保留各自布局，不消费该字段。
- 脚本 API 的 `label.new(..., offsetY)` 选项/参数写入 `DrawingText.offsetY`；`label.setYOffset(id, value)` / `label.getYOffset(id)` 读写该字段（已删除标签读取返回 `0`，非有限值抛错）。
- 偏移是屏幕逻辑像素，不是价格单位，缩放时不会随价格轴漂移；裁剪按锚点索引判断。

## 边界

- 新增文字类型必须复用上述布局与度量函数，不在形状几何中内联另一套标签偏移。
- 气泡样式不在当前模型内；`offsetY` 是显式偏移契约，不模拟 Pine 气泡样式。
