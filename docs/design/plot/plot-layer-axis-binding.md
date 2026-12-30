# Plot 渲染层绑定实例轴

同一个 Pane 可以包含多个量级不同的指标（例如 MACD 与 ENE）。框架通过轴解析器为实例派生轴身份，并分别计算可见范围；对象轴身份由 Pane 与量纲组派生（`engine/pane/axisGroups.ts`），不维护全局价格轴常量。

`createPlotLayer` 把收到的 `axisId` 传入 `createIndicatorRendererLayer`，公共 `bindRenderAxis` 在绘制上下文上显式绑定 `axis`（不存在时抛异常），并从绑定轴派生线性数据空间变换（或使用调用方已提供的显式 `dataTransform`）。这样屏幕空间投影与数据空间图元都使用实例所属的轴，不会错误使用 Pane 主轴后落到可视区域之外。轴身份仍由框架统一派生，Plot 渲染层只负责传递，不自行推导轴或合并不同指标的数值范围。

GPU 表面合成保留每次提交的坐标变换：Scene 只合并裁切、DPR 与数据变换都相同的相邻提交，不从裁切查找历史批次并覆盖变换；相邻合批同时保持图层绘制顺序。直出失败时使用同一批次自带的变换回落到 Canvas 2D 合成。
