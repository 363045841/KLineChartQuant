# Scene 单一合成链路

本文定义 Scene 对绘制目标、层序、帧内合成与后端直出的唯一所有权。每个后端只提供 `Renderer.primitives` 与生命周期；蜡烛、Plot、drawing 与指标输出都通过同一公共原语执行器写入 Scene 选择的原生 Canvas 目标。

## 目标层带与 Layer 契约

Scene 定义三个固定层带：`main`、`drawing`、`overlay`，`SCENE_TARGET_Z` 分别为 `0 / 1 / 2`。role 到目标带的映射唯一由 `scenePaintTarget` 给出：`content → main`、`drawing → drawing`、`overlay → overlay`。同一目标内按 z 升序稳定排序（相同 z 保留注册顺序）；跨目标固定按层带顺序排列。Pane 的 DOM Canvas 层也使用同一份 `SCENE_TARGET_Z` 作为 z-index，Scene 与 DOM 不各自维护层序。

Layer 分两类：

- `kind: 'draw-list'`：类型与运行时上下文都不含 `ctx`，只能通过 `primitives(primitives, dpr, transform)` 提交纯增量原语，因此无法在绘制中 clip、清屏、读回或修改坐标系。相邻 draw-list 图层可由 Scene 合并成同一合成批次。
- `kind: 'context'`（缺省）：获得完整 `ctx` 与同一个 `primitives` 入口；Scene 在进入前落盘已有批次，调用外层 `save()/restore()`，退出后再落盘，保证其自带的裁剪、清屏与状态修改不泄漏到同帧其他图层。

`main` 与 `drawing` 目标按 Pane 边界裁剪，`overlay` 不受 Pane 裁剪；裁剪矩形只由 Pane 的 `bounds` 构造，不使用价格留白或图例高度。两类图层收到的 `primitives` 都是 `PrimitivePaint(primitives, dpr, transform)` 形状，目标已由 Scene 绑定，图层不能自行选择输出画布。

## 帧内合成器

Scene 为每个目标 Canvas 建立 `PrimitiveComposer`（`rendering/primitives/impl/composer.ts`）：

- 连续提交的原语累积在同一批；直到目标级状态（仿射变换、`globalAlpha`、`globalCompositeOperation`、`filter`、阴影）或 `dpr`、`DataTransform` 变化时才切段。切段和帧末落盘时按提交时记录的状态重放，跨层合并不会改变坐标、透明度或阴影语义。
- 图层级填充色、线宽等状态不属于批次边界，原语自己声明绘制样式。
- 帧末统一落盘；每个目标按实际切段次数合成，不再为每个 Layer 各做一次全目标离屏渲染与整张拷贝。

## 主图带直出与三段叠放

GPU 后端（WebGL2/WebGPU）为每个 Pane 提供一张可见的主图带画布 `mainGpuCanvas`，纯增量图层的几何直接写入该表面，不再经过 Canvas 侧的整张 `drawImage`；主图带的 2D 主画布继续承载文字与 `context` 图层。由此形成固定的叠放顺序：

1. 可见 GPU 表面：所有 `role: content` 的 draw-list 几何（背景网格、主行情、指标、比较线等）；
2. 2D 主画布：draw-list 图层提交的文字，以及所有 `role: content` 的 `context` 图层；
3. drawing 画布：正式绘图对象（仅当需要时创建）；overlay 画布：会话预览、极值标记、最新价线、市场轮廓等动态或叠加内容。指标图元归入 `content` 角色并写入 main 目标，不额外占用 drawing 画布。

drawing / overlay 都在各自目标画布上由 Scene 选择层带，业务 Layer 不自行选择输出画布。

### 直出细节

- Scene 对提交到可见表面的原语按 `kind === 'text'` 拆分：几何累积为按裁切、DPR、`DataTransform` 分组的 `SurfaceBatch`，文字按层序累积，待表面批次完成后交给 Pane 的稀疏文字表面（`FramePaint.paintText`）。没有 `paintText` 或存在 main `context` 图层时，文字改经目标合成器写入 2D 主画布。
- 背景带必须使用 draw-list 原语；`ctx` 绘制的背景会落到其上方的 2D 主画布，从而覆盖 GPU 表面的行情几何。
- 可见表面清屏由 Scene 在每帧首个批次前执行 `clear=true`；若直出 `paint` 返回 false 或抛错，Scene 记录错误并把这批原语回落到 2D 主画布（必要时触发 `ensureMainTarget` 分配后备存储），回落后行为与 Canvas 后端一致。失败不留下半批 GPU 像素。
- WebGL2 直出画布关闭 `antialias`、开启 `preserveDrawingBuffer` 以支持截图读像素；离屏目标关闭 `preserveDrawingBuffer`，合成后不保留上一帧。WebGPU 直出表面直接写入画布 current texture，不创建多采样目标也不做 resolve；离屏目标共享同一 GPU device 的深度/模板纹理，按目标尺寸只增不减。两种后端的目标级 MSAA 都关闭，抗锯齿由解析形状/段着色器的距离覆盖率承担，三角化路径（带子、非解析描边、stencil mask）边缘依赖采样策略。
- 直出表面只接受几何原语；文字批次不进入 GPU 路径，GPU 后端的 `paint` 对含文字批次整批走 Canvas 单次重放。非默认目标级状态（非 1 的 `globalAlpha`、非 `source-over` 合成、阴影、滤镜）与非 DPR 对齐的仿射变换也由 Canvas 执行，避免 GPU 预剔除或坐标假设改变语义。
- 可见画布由 Pane 创建、定位和定尺寸：后端切换或切到不支持直出的 Canvas 后端时，`PaneRenderer.getMainGpuSurface()` 丢弃旧画布并在需要时重新创建（一个 canvas 只能获得一种上下文类型）；尺寸由 Pane 布局在帧内提交，GPU 私有离屏目标在实际绘制时跟随目标尺寸。
- WebGPU 的宿主 device 与原语设备由同一个 `createWebGPURenderer` 释放；WebGL 离屏缓冲只释放自持资源，可见画布尺寸归 Pane。

## 帧内容与截图

`ChartRenderer` 只有在帧内容版本变化、存在待处理 hover 或显式 Overlay 请求时才提交 Scene；Scene 内部以一次 `paint({ panes })` 完成全部 Pane 的层级选择、直出与合成。帧内容版本只比较显式输入（数据版本、几何、设置、主题、指标投影、Layer 列表与显隐等），不读取 Layer 私有可变状态；外部 Layer 修改私有内容后必须调用 `requestRender()` 使缓存失效并调度下一帧。

截图在帧事务完成后由 `captureFrame` 回调同步读取各 Canvas 像素（不读回 GPU 纹理、不替换源画布），再按 DOM 裁剪与层叠顺序复制到离屏画布，最后合成 DOM 浮层；屏幕消费与截图读取的是同一次 Scene 合成后的像素，没有可见 GPU surface 的特殊分支。

## 边界

- 文字直接由 Canvas 绘制，GPU 目标只承载几何原语；坐标轴、十字线与第三方自定义 Canvas 插件使用各自的轴表面或覆盖层，不经公共原语引擎。
- 不实现局部重绘；`Main`/`Overlay` 更新语义、正式图元像素保留与拖拽预览隔离继续有效。
- 真实浏览器回归入口为 `bench/primitives.html`，它同时挂载完整 Chart、Pane DOM 与 Scene，用于验证三后端像素、层序与截图一致性；jsdom 不伪造 GPU context。
