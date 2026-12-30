# 含文字批次由 Canvas 单次重放

GPU 后端只执行纯几何批次；批次中出现任意 `text` 原语时，整批原语按原顺序交给 Canvas 后端重放，与 Canvas 后端走同一执行路径、同一代价。

## 规则

- `createGpuPrimitiveBackend.paint` 在 `primitives` 含 `kind: 'text'` 时直接调用 `paintCanvasPrimitives(target, primitives, dpr, dataTransform)` 并返回成功；不创建 GPU device、不准备几何、不产生 `compositions`，也不按文字位置切段或创建 staging 画布。
- 纯几何批次仍整批准备、一次离屏渲染、一次合成，`compositions` 每批最多为 1。
- 含文字批次按顺序一次读完，不存在“前半批已上屏、后半批失败”的部分输出；图文交错顺序由同一次 Canvas 重放保证，不把所有文字挪到批次末尾。
- 主图带的 `draw-list` 图层由 Scene 拆分：几何写入可见 GPU 表面（若存在），文字累积到 Pane 的稀疏文字表面或经合成器写入上方 2D 主画布；文字与几何分属固定 DOM 层，层序由 Scene 决定，不依赖提交次序跨层混排。没有直出表面或存在 main `context` 图层时，整批原语经目标合成器由 Canvas 执行。
- `drawing` / `overlay` 等目标上的 draw-list 图层含文字时，同批整批走 Canvas 路径；`context` 图层直接持有 Canvas 上下文，不受本规则影响。
- 该规则不改变坐标轴、十字线、第三方自定义 Canvas 插件与局部重绘策略。

## 验证

- `packages/core/src/rendering/primitives/__tests__/gpu.test.ts` 验证含文字批次不创建设备、`compositions = 0`、`drawCalls = 0` 且矩形→文字→圆顺序不变；纯几何批次只有一次离屏渲染与一次合成。
- `bench/primitives.html` 验证三后端像素与计数回归，含文字批次的绘制顺序与 Canvas 一致。
