# 渲染后端默认值由能力探测提供

`rendererBackend` 的默认偏好由一次同步渲染能力探测得到，而不是固定常量；用户设置或布局中已保存的值优先于探测默认值。

## 取值优先级

| 优先级 | 来源 |
| --- | --- |
| 1 显式覆盖 | 组件 `settings` prop 中显式声明的 `rendererBackend` |
| 2 布局配置 | 活动布局归档中保存的 `rendererBackend` |
| 3 探测默认 | `detectRendererTier()` 经 `mapRendererTierToBackend` 映射的结果 |

布局恢复后，Vue 只把 `settings` prop 中值非 `undefined` 的字段覆盖到控制器（`declaredSettings`）；缺失字段由 `normalizeSettings` 补齐探测默认值。设置归档规则见 [图表布局文档](../state/layout-document.md)。

## 探测与映射

能力探测位于 `foundation/utils/rendererCapability.ts`，同步按 `webgpu → webgl2 → canvas2d` 顺序尝试，返回 `RendererTier` 与原因：

| RendererTier | rendererBackend |
| --- | --- |
| `webgpu` | `webgpu` |
| `webgl2` | `webgl` |
| `canvas2d` | `canvas` |
| `none`（SSR / 无 document / 无可用上下文） | `webgl` |

`mapRendererTierToBackend` 是纯函数，可独立测试。`router` 保持探测能力只依赖 `errors`，避免 foundation 反向依赖 rendering。

## 默认值解析

`SettingItem.default` 接受值或 `() => SettingValue`；`resolveSettingDefault(value)` 在消费时求值，函数形式返回结果，其余原样返回。消费点是 `normalizeSettings`（缺失键时 `source?.[key] ?? resolveSettingDefault(item.default)`）与统一设置页的重置本页（对当前页每个字段解析默认值后一次提交 patch）。

`rendererBackend` 的默认值指向 `defaultRendererBackend`：首次调用执行一次 `detectRendererTier()` 并把结果缓存到模块级变量，保证探测一次；函数惰性求值，import 不触发探测，Node/SSR 下导入安全。

## 运行时边界

探测结果只作为**初始偏好默认**，不是运行中的生效状态源。实际生效后端由 `RendererHost.runtime.effective` 与 `status` 表示：创建或切换时按 `webgpu → webgl → canvas`、`webgl → canvas`、`canvas` 的降级链选择可用 Renderer，并释放旧 Renderer；WebGPU 设备丢失时尝试降级到 WebGL。设置变更经 `projectChartSettings` 调用 `switchRendererBackend` 后请求 `All` 重绘。偏好与生效后端的完整状态约定见 `docs/rendering/rendering-pipeline.md`。
