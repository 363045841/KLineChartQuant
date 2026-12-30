# 第三方渲染层注册决策

关联：[issue #282](https://github.com/363045841/KLineChartQuant/issues/282)；运行时契约与接入示例见 [Core 渲染架构](../../rendering/rendering-pipeline.md)。

## 契约

- Controller 与插件共用同一个 `ChartRendererAccess` 服务（`CHART_RENDERERS_SERVICE`），所有层操作落到现有 Scene。接口只有 `useRenderer(layer)`、`removeRenderer(id)`、`getRenderer(id)`、`requestRender()`。
- 查询与移除只接受完整 `Layer.id`，不隐式添加 `plugin:` 前缀，也不提供名称/ID 双通道；内部指标管理器显式把指标渲染名称转换为 Layer ID。
- `useRenderer` 在 Layer 成功挂载到 Scene 后才转交所有权；重复 ID 由 Scene `addLayer` 抛错（首个实例已挂载，重复注册不覆盖、不释放已有实例）。
- `requestRender()` 清空帧内容版本缓存并在下一帧重新绘制，供外部 Layer 在私有数据或显隐变化后使用；绘制仍由 FrameTransaction 与 rAF 合并。
- Scene 是已挂载 Layer 的释放所有者：`removeLayer` 与 `Scene.dispose` 均调用 Layer `dispose()`；移除后对旧 ID 的操作无效果。重复挂载之前不转移所有权。
- 指标实例层随实例删除释放；系统层跨视图保留，仅由 `activeRenderers$` 状态投影控制显隐（规则见 [渲染器可见性投影](./renderer-visibility.md)）。
- 插件生命周期操作经 PluginHost 顺序执行；销毁时停止接收新操作、等待已接受操作完成并在 Scene 释放前完成卸载。`Controller.dispose()` 返回可等待的 Promise，让宿主确认异步插件卸载结束。
- 插件在 `uninstall` 中移除自有 Layer 并取消订阅；宿主直调 overlay 的业务生命周期；图表销毁兜底释放剩余 Layer。

## 边界

- 不新增绘制机制，不加载外部模块到 Core，不改变 `@Indicator` 的内置状态契约派生名称。
- 未成功挂载的 Layer 仍归调用方所有；外部 Layer 修改私有内容后必须调用 `requestRender()`，不能依赖帧版本自动发现。
