# 默认绘制统一原语与稀疏文字表面

本文规定默认绘图/指标输出的公共原语提交、Scene 目标路由与主图文字表面所有权；不覆盖 GPU 后端内部实现、Worker 或开发模块内存基线。

## 公共原语与 Scene 路由

- 默认 drawing 投影由不接收画布上下文的 builder 转换为 `PaintPrimitive`；用户图元、指标图元与交互预览共用同一投影与 `shapeToPrimitives` 适配器。显式提供自定义 `PrimitiveRendererSet` 的扩展仍使用 `context` layer 与 Canvas renderer。
- 比较线、足迹/市场轮廓、极值标记、最新价线以及坐标轴标签、范围带、十字线均只提交公共原语，由 Scene 解释器统一执行；Canvas 后端或自定义 context 图层在 `context` 模式内按原顺序绘制，混合图文保持遮挡语义。
- Scene 同时按图层目标与 `kind` 决定路由：只有 `main` 目标的 `draw-list` 图层可以使用主图 GPU 直出表面；`drawing` 与 `overlay` 目标保持各自层带。主图几何与文字分属两个 DOM 层，沿用几何在下、文字在上的语义。
- 主图存在自定义 `context` 图层或 GPU 不可用时，不启用稀疏文字路径，完整 2D 主画布承担绘制；不得为 drawing、overlay 或坐标轴强制新增 GPU DOM 表面。

## 文字表面池

- 主图文字经 Scene 汇集后一次提交给 Pane 拥有的 `TextSurfacePool`。文字池以 256×256 物理像素网格分配独立 canvas，网格按物理像素边界拼接，局部文字坐标扣除网格原点，避免额外缩放与 DPR 错位。
- 字体度量包含基线、旋转、行偏移及 `maxWidth`；跨格文字在每个相交网格按原顺序重放。空字符串不分配表面；失效网格立即移出 DOM 并将 canvas 后备存储归零，不依赖浏览器延后释放。
- 只有 `main` 更新才替换文字池；单独 `Overlay` 更新保留已有 main 文字像素。隐藏 Pane、空数据、切换完整 Canvas 模式与销毁释放文字池；十字线隐藏时释放其独立表面，不仅清空并长期保留整幅像素。

## 主画布后备存储策略

- GPU 可直出且 main 没有自定义 `context` 层时（`sparseText`），完整 main 2D canvas 保留布局 CSS 尺寸，像素后备存储归零；几何由 GPU 表面绘制，文字由文字池绘制。
- Canvas 后端或存在 main 自定义 `context` 层时恢复完整后备存储并清空文字池；`ensureMainTarget` 在 GPU 直出失败时同帧恢复完整主画布并重放完整几何。
- 任何后备存储尺寸/状态变化之后都恢复当前 DPR 变换；Overlay 画布仅在本帧确有图元或自定义 context 使用时保留后备存储，帧结束不需要时归零。
- 所有绘制内容都通过统一 `primitiveSink` 提交；后端绘制失败时整批回退到 Canvas，避免部分提交造成透明度叠加。

## 约束

- 新绘制内容应提交公共原语并声明正确的 `role`/目标；除显式声明的自定义 context 扩展外，业务绘制不直接持有上下文绘制状态。
- 文字表面与主画布后备存储归 `PaneRenderer` 所有；Layer 不自行创建或缓存全尺寸画布。
