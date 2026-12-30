# 图表截图与帧取景

截图使用原图物理像素，不经过 DOM/SVG 缩放，也不切换用户当前渲染后端。`ChartRenderer` 的 Canvas2D 画布与可见 GPU 表面都由 Scene 按顺序合成到 DOM；截图只读取这些原生 Canvas。

## 帧取景

`ChartController.captureFrame(capture)`（实现经 `Chart.captureFrame` → `ChartRenderer.captureFrame`）请求一次完整重绘，并在帧事务的绘制完成位置同步调用宿主捕获函数。捕获函数收到唯一的帧上下文 `ChartFrameCaptureContext = { dpr }`。

- 绘制失败时挂起请求以该错误拒绝；图表销毁后新请求直接以 `DISPOSED` 拒绝。
- 捕获函数返回 Promise 时，异步合成在帧完成之后继续，不阻塞后续绘制。
- `captureFrame` 不暴露后端 surface 或读回接口；WebGL/WebGPU 只是 Scene 内的绘制后端，不参与截图协议。

## 宿主合成

`packages/vue/src/composables/chart/captureChartImage.ts` 是默认截图合成入口：

1. 在同一个同步阶段遍历图表根元素下的可见 Canvas，按整数物理像素位置复制原始像素（`canvas.width/height` 一比一复制，不重采样），记录祖先裁剪区域、可见性与层叠顺序。
2. 异步把不含 Canvas 的 DOM 浮层转换为 SVG/HTML 图层；排除 `.pane-axis-settings` 交互控件，并清除图表宿主背景色，避免重复铺底。
3. 按整数物理尺寸建立最终 Canvas：先铺背景色，再按层叠顺序裁剪绘制各 Canvas 快照，最后叠加 DOM 浮层。

`useChartScreenshot` 在合成结果上统一追加背景留白与独立水印页脚（品牌字标与品种名分行），再编码 PNG；下载与复制到剪贴板共用同一条合成链路。点击截图时固定品种代码与名称，避免异步过程中切换品种导致水印或文件名错位。
