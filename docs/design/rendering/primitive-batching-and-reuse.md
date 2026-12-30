# 原语合批、几何缓存与资源复用

本文定义公共原语在 Canvas、WebGL2 与 WebGPU 后端中的合批规则、解析式描边、CPU/GPU 资源复用与可观测指标。所有层仍按既有失效条件整层重绘，不做局部重绘、脏矩形或局部合成；正式 drawing 与 session 的像素隔离与失效规则保持不变。

## 批次边界与有序绘制

- `PaintPrimitive` 包含圆、矩形、`rects` 矩形批次、填充、描边与文字；业务层只提交有序原语，后端不得跨实例、网格、复杂路径或 Canvas 文字边界重排。
- 圆、矩形与圆角矩形（含带边框锚点）共享解析形状实例布局，位置、尺寸、圆角、填充/描边颜色和描边宽度都是实例属性；相邻形状无论颜色是否相同都保留提交顺序并合批。`rects` 以 `Float64Array` 每 4 个数表示一个矩形，在准备阶段逐根剔除视口外矩形并写入同一实例管线。
- 简单折线与小型凸轮廓直接以三角形绘制；单条圆端线在几何层生成完整胶囊轮廓，避免半透明端帽重叠混合。多轮廓或非凸填充，以及半透明描边，进入 stencil 路径；只有相邻、填充规则相同且包围盒互不相交的 stencil 对象共享 mask/cover，否则先落盘再开启下一组。
- 不透明描边即使由三角化轮廓生成也直接按三角形绘制，不经 stencil cover；重叠在完全不透明时结果不变。多段半透明描边仍使用 stencil 与 nonzero 并集，避免接缝重复混合；单段直线的完整轮廓直接绘制。
- 文字只由 Canvas 绘制，不生成字形纹理。批次中只要出现 `kind: 'text'`，GPU 后端就把整批按原顺序交给 Canvas 后端重放，整批一次绘制，不产生离屏渲染或 staging 拷贝；纯几何批次仍先写离屏目标再一次合成到 Scene 指定目标。

## 解析式描边（GPU 后端）

WebGL2 与 WebGPU 都通过 `createPrimitivePreparer(colors, { segments: true })` 启用解析式描边；每个段实例保存四个点、半宽、颜色与标志位（`SEGMENT_FLOATS = 14`），顶点着色器只把包围盒扩到覆盖区域，覆盖率在片元着色器按距离计算。

- **胶囊区域**：用于不透明、开放、非虚线、圆角连接且圆端帽的描边。相邻段共享圆盘按角平分面划分归属；起始端取正面、末端取背面（含平面），没有相邻段的一端不裁剪。`normalize(u_prev + u_this)` 计算角平分面，180° 折返退化为与两段都垂直的方向。折线在两像素内自折返时，不相邻实例仍可能命中同一像素并重复混合，这是该近似算法的边界。
- **凸四边形区域**：用于不透明、开放、尖角连接、非圆端帽（`butt`/`square`）的描边，虚线同样适用。相邻段共享切边，四边形互不重叠、不留缝，端帽与拐角由四边形距离场产生抗锯齿；`dataSpace` 的此类描边先投影到屏幕坐标再生成四边形，线宽保持逻辑像素。
- **回退到三角化/stencil**：半透明描边、闭合路径、宽度非正、`bevel` 连接、圆角连接配非圆端帽或带有效虚线的描边。解析区域与三角化路径共享同一 `segments` 选项和覆盖率约定，检查实现见 `packages/core/src/rendering/primitives/impl/strokeRegions.ts` 与 `preparation/impl/strokes.ts`。

## CPU 几何缓存与 GPU 上传

- CPU 几何缓存键由样式（含 DPR 与描边/填充参数）和平移归一化后的路径坐标构成；先做 FNV 哈希，再逐点精确比较坐标快照，支持可变数组并避免碰撞误用。颜色不参与三角化失效，平移只写入顶点偏移。
- 原始对象包围盒在三角化前剔除：描边按 `width / 2 × miterLimit` 扩展（非 miter 连接按 `width / 2`），矩形批次自行逐根剔除；`outside` 判定完全位于逻辑视口外的对象。
- 缓存容量同时限制 1024 条与 64 MiB；淘汰按批进行，同一批内使用的条目不参与淘汰，避免同帧先构建的几何被后构建的几何挤出。缓存保存 `Float64Array` 坐标与 `Float64Array` 顶点；写入 GPU 顶点缓冲时才转换为 `Float32Array`。
- 每种数据（顶点、实例、段实例）各有一个按容量倍增的连续 CPU 缓冲：`FloatArena` 只记录本次实际写入区间，`UploadRange` 给出偏移与视图；GPU buffer 按相同布局复用，已分配缓冲只上传非空上传区间，未变化的数据零上传但仍完成整层绘制。离屏目标尺寸与缓冲容量都只增不减。
- WebGL 不在对象热路径逐对象 `bufferData`，不使用白色纹理，也不在绘制热路径调用 `getError`；WebGPU 复用 viewport uniform 与绑定组，离屏设备按需创建并复用。
- 常见颜色值（`#rgb`、`#rgba`、`#rrggbb`、`#rrggbbaa`）直接解码；其他 CSS 颜色由后端私有 `ColorResolver` 用 1×1 Canvas 读回并写入 LRU 缓存（最多 256 条）。

## 批级复用

- **数据空间带子填充**：`MeshWriter` 按原语下标保存上一批的 `FillSpan`；当路径数组元素、样式字段（颜色、透明度、`fillRule`、`band`、`dataSpace`）与 fade 区间都相同，且 arena 游标落在上一段起点时，直接 `skip` 已写区间并复用同一 `PreparedDraw`，不产生新的顶点写入，`PreparedBatch.uploads.vertices` 为空。该复用依赖投影层在数据或窗口分桶变化时重新分配路径数组，生产者不得原地修改已提交的点坐标。
- **解析式段实例**：`StrokeWriter` 同样按原语下标记录上一批段范围；路径元素、虚线、颜色、线宽、连接与端帽一致且游标一致时跳过写入并复用 draw，`uploads.segments` 为空。数据空间折线的 `offsetX` 不参与样式比较，只由 uniform 提供。
- PreparedBatch 只暴露 `uploads.{vertices,instances,segments}` 范围与统计字段，没有单独的 changed 标记；后端以 range 是否为空决定是否比较/上传。

## 数据空间原语与帧变换

`DataTransform`（`offsetX`、`yScale`、`yOffset`）把数据空间的点映射为屏幕逻辑坐标：`x - offsetX`、`y * yScale + yOffset`。它是可选的线性轴变换，由调用方经 `RenderContext.dataTransform` / 原语提交参数传入；当前 `ChartRenderer` 创建的 Pane 上下文传入 `dataTransform: undefined`，因此常规图表帧中的 Plot 点按屏幕空间热路径投影，后端与渲染器仍完整支持显式传入 DataTransform 的数据空间调用。

- GPU 网格着色器用顶点上的 `mode` 区分屏幕几何与数据空间几何，解析段着色器用 `SEGMENT_FLAGS.dataSpace`；数据空间坐标先按 `dataOrigin` 归一化，再用 `rebaseDataTransform` 合并局部原点，最终仍以 `Float32Array` 上传。Canvas 后端在 `appendPaths` 中用同一组参数写路径。
- 数据空间填充仅在带子形状（`band: true`）上进入准备器的数据空间路径；`bandTriangles` 把上下两条链展开为零重叠条带。Canvas 对数据空间填充按路径数组引用缓存 `Path2D`（不支持 `Path2D` 的环境退回逐点写入），滚动与轴缩放只改变换矩阵；数据空间描边不使用 `Path2D` 缓存，保持 1px 逻辑线宽不被纵向缩放拉扁。
- 提交链路必须把 `transform` 从 Scene 合成器透传到每个后端；任何包装层丢失该参数都会使数据空间点按价格数值落到屏幕外或错误位置。
- 世界 X 到屏幕 X 的唯一取整规则是 `Math.round(worldX * dpr - scrollLeft * dpr) / dpr`，即先换算到物理单位再相减并取整一次；不得分别取整世界坐标与滚动量，否则锚点不动时两者各自跨越阈值会造成 1 像素往返。屏幕几何缓存保留连续世界坐标，屏幕投影每帧重算；缓存按坐标快照比较，不依赖上次取整结果。
- Plot 投影在可见范围两侧各多投影半屏（至少 2 根）以覆盖纯滚动；数据空间折线/带子缓存按可见跨度取 2 的幂分桶，并在两侧各留一桶，因此分桶与引用不变时不重新投影或重新三角化。

## 柱体可见区间与屏幕缓冲复用

- 蜡烛 Layer 的世界缓冲跨帧保留且容量只增不减；屏幕缓冲按世界 `Float64Array` 在 `WeakMap` 中缓存，容量不足时按 1.5 倍扩展。每帧只把与视口横向相交的柱按下标紧凑写入屏幕缓冲，`rects` 的长度即本帧可见柱数，视口外柱在投影阶段跳过。
- `rects` 不引入二分查找：空心蜡烛的边框与实体共用批次时宽度不同，`x + width` 不保证单调；每根柱只做两次边界读取即可判定横向相交，纵向裁剪交给消费端。
- Canvas 后端在重放 `rects` 前逐根剔除视口外矩形（与投影端的横向裁剪一致，并补足纵向剔除）；单个形状与路径不做逐原语包围盒剔除，其提交范围已由时间窗口投影限制，额外扫描会改变贴边几何的绘制结果。

## 指标与验证入口

- `PrimitiveBackend.getMetrics()` 返回最近一次完整 `paint` 的开销计数：`primitives`、`culled`、`geometryBuilds`、`geometryHits`、`drawCalls`、`uploads`、`uploadedBytes`、`submissions`、`compositions`、`prepareMs`、`renderMs`。这些是 CPU 侧准备/提交计数，不代表 GPU timestamp；只有完成等待（`waitForIdle()`，仅供基准使用）不能换算 GPU 执行耗时。
- 直接可见表面的 `PrimitiveSurface.paint` 不经过离屏合成，其指标由后端实现自行决定，不属于 `getMetrics()` 契约。
- 真实浏览器像素与计数回归入口为 `bench/primitives.html`；GPU 编译、绘制与解析 AA 必须在浏览器中验证，jsdom 测试只覆盖准备、缓存、上传范围与命令语义。
