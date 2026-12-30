# 回归通道拖拽的数据右边界

本文规定回归通道在拖拽、预览与整体平移时遵守已有数据右边界；不覆盖其它图元的未来槽位能力。

## 约束

回归通道依赖两个端点之间的已有 K 线收盘价；通用拖拽允许锚点进入未来槽位，但回归计算遇到越界索引不生成几何。交互入口因此对回归通道启用 `clampDataEnd`：

- `resolveDrawingPointer` 的坐标顺序为 Pane 出界钳制（`clampPaneId`）→ Shift 锁角 → `clampDataEnd`（把 X 限制在最后一根 K 线中心的 `logicalToX(dataLength - 1)`）→ 磁吸 / 槽位吸附 → 写回。
- 绘制预览、确认落点与单端点编辑都启用 `clampDataEnd`，保证预览持续显示并保存已有槽位的绝对时间；端点存储顺序不影响边界判定。
- `DragHandler` 对声明 `clampBodyToDataEnd` 的图元限制整体水平位移，取所有拖拽图元共同允许的最小位移，保留端点与图元间距；多选整体拖拽共用这一受限位移。
- 回归计算本身仍只接受有效数据索引；普通趋势线、射线等未声明 `clamp*ToDataEnd` 的图元继续支持未来槽位。

## 共同坐标接口

边界查询、跨周期映射与屏幕换算统一经过公共 `FrameCoordinates`；锚点解析与槽位规则见 [绘图锚点契约](./drawing-anchors.md)。
