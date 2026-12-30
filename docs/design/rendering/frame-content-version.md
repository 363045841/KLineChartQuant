# 帧内容版本与绘制跳过

`ChartRenderer` 在帧事务的 derive 阶段比较主层与交互层输入，决定本帧是否跳过准备与上屏。版本输入只包含显式声明的事实，不读取 Layer 私有可变内容。

## 输入快照

- **主层**：渲染器/场景渲染器、数据提交版本、比较内容输入、周期、数据视图、主序列渲染偏好、足迹状态、视口（scrollLeft、plotWidth、plotHeight、viewWidth、viewHeight、dpr）、尺寸与轴宽参数、options、设置、主题、轴工作区、指标渲染状态快照、指标计算快照、活动 mode、Scene Layer 列表与显隐、各 Pane 渲染器/Pane 身份与高度、轴刻度类型/内容区/基准价等。
- **交互层**：十字线位置/索引/价格/锁定状态、活跃 Pane、拖拽状态、悬停索引、tooltip 位置、绘图与选中集合、图例配置、会话覆盖、框选、磁吸指示与本帧倒计时文本。derive 阶段读取一次时钟派生倒计时；倒计时 timer 只用于续订下一帧，不直接触发绘制。
- 两版本逐项 `Object.is` 比较；版本数组在渲染过程中重建，不缓存旧版本。

## 跳过与更新级别

- `mainChanged` 时绘制 `All`；否则仅 `overlayChanged` 时复用上一帧封存几何绘制 `Overlay`，保留主画布像素。`input.level === UpdateLevel.Overlay` 的显式请求始终执行（用于临时预览等无法稳定编码的输入）。
- 两个版本相同、没有待处理 hover 且不是显式 Overlay 时跳过：不准备帧几何、不清屏、不调用 Scene 或 GPU。存在待处理 hover 时仍执行事务，以便几何封存后完成命中推导。
- 成功绘制后才更新 `paintedMainVersion` / `paintedOverlayVersion` 并写入 `cachedDrawFrame`；绘制抛错不会提交版本。无数据时帧为空，清空全部画布并重置版本与缓存。
- resize、视图切换、非跳过帧尺寸提交等会使几何缓存与帧版本失效；异步指标结果到达时以新的投影 Map 身份触发主层版本变化；`requestRender()` 显式清空版本并调度下一帧。

## 后端与像素保留

- WebGL2 可见直出表面保留绘图缓冲（`preserveDrawingBuffer`）以支持跳帧期间继续显示与截图读像素；离屏 GPU 目标不保留上一帧。
- WebGPU 只在真正提交表面/目标绘制时获取 current texture；跳过帧不触发 Scene 或 GPU 提交。显式 Overlay 帧只重绘 overlay 目标，主图带可见表面不重绘。
- 截图的 `captureFrame` 先强制失效并调度 `All`，在完整帧完成后的同一事务回调中读取合成后的 Canvas，不依赖跳帧状态。

## Layer 契约

Scene Layer 的公开输入只有 Layer 身份/顺序/显隐、Pane 与 `paint`；帧版本不扫描 Layer 私有字段。外部 Layer 在版本输入不变时修改私有内容，必须调用 `ChartRendererAccess.requestRender()`（`invalidateFrame` + `scheduleDraw`）或把变化反映到显式输入中，否则下一帧可能被跳过。
