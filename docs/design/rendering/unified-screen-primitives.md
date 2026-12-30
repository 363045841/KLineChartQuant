# 有序屏幕原语与三后端绘制

本文定义业务渲染与 Canvas / WebGL2 / WebGPU 后端之间的公共原语契约。Plot、指标输出、蜡烛、绘图与覆盖层只投影几何与排版并提交有序 `PaintPrimitive`，由同一套 Scene 与原语后端完成栅格化。

## 原语与业务边界

`PaintPrimitive` 包含多轮廓 `fill`（含带子、渐变与数据空间标记）、带样式 `stroke`（虚线、线帽、连接、miter、偏移）、`circle`、`rect`、`rects` 同色矩形批次与 `text`。业务模块不调用具体后端的私有接口：圆、矩形与圆角矩形在 GPU 上使用解析形状实例管线，箭头等复合图形归约为通用路径或形状，不增加后端专用方法。坐标轴、十字线与第三方自定义 Canvas 插件不经过这套原语引擎。

## 后端绘制规则

- **Canvas**：`createCanvasPrimitiveBackend` 按原语顺序调用原生 Canvas API，`rects` 逐根剔除视口外矩形；含 `DataTransform` 的数据空间路径按同一线性变换写入。文字、阴影、滤镜与任意路径语义均由浏览器承担。
- **GPU（WebGL2 / WebGPU）**：基础形状实例化，简单折线与带子使用连续顶点直绘；复杂填充通过有向三角扇累计 stencil winding，支持凹形、自交、多轮廓与 `evenodd`；复杂描边在共享几何层展开为同向轮廓后以 nonzero 并集绘制，虚线按路径长度连续切分；解析式描边与合批细节见 `./primitive-batching-and-reuse.md`。
- 每批先写入隔离的 GPU 目标，完整成功后才合成到 Scene 选定的目标画布；后端 `paint` 返回 false 或抛错时，`primitiveSink` 把整批原语回落到同一目标的 Canvas 绘制，保证不会留下半批输出。GPU 内部资源、offscreen 设备与 `createSurface` 直出由各后端管理，失败时销毁并允许下批重建。
- `Renderer.primitives` 是唯一且必需的后端绘制能力；主图带的可见 GPU 直出表面由 `PrimitiveBackend.createSurface` 提供，Scene 同时决定目标层序、裁剪与合成时机（见 `./scene-owned-composition.md`）。

## 文字

文字只由 Canvas 绘制，不生成 GPU 字形纹理。GPU 后端收到任何 `text` 原语时，整批原语按原顺序交给 Canvas 后端单次重放：图文交错顺序与 Canvas 后端一致，且不为每一段文字做一次整画布合成；纯几何批次仍走一次离屏渲染与一次合成。主图带的 draw-list 文字由 Scene 拆到上方 2D 主画布，详见 `./text-batch-canvas.md`。

## 边界

- 不实现局部重绘；各层按既有失效条件整层重画。
- 坐标轴、十字线与第三方自定义 Canvas 插件保持各自的 Canvas 表面，不迁移到公共原语引擎。
- 真实浏览器回归入口为 `bench/primitives.html`（`pnpm exec vite --config bench/vite.config.ts` 启动后访问）；页面直接调用各后端 `paint`，GPU 失败会报错而不经过 Canvas 回退，用于检查三后端与多 DPR 的像素和绘制顺序正确性。该页面是像素正确性检查，不是性能基准，也不承诺不同后端的边缘抗锯齿像素完全一致。
