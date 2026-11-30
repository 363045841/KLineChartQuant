## 📋 组件 Props

`KlineWorkbench` 是对外唯一发布的组件。它自己的 props 只控制功能开关与数据选择；图表配置放在 `chart` 对象里，由工作台转发给图表组件。

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| `agent` | `boolean` | `true` | 是否显示 Agent 面板；`false` 时不创建浏览器 Agent 宿主 |
| `scripts` | `boolean` | `true` | 是否加载内置脚本指标与警报面板；`false` 时不创建脚本 Worker 池 |
| `initialAgentPanelOpen` | `boolean` | `false` | Agent 面板初始是否展开 |
| `agentContextActive` | `boolean` | `true` | 当前工作台是否为活动图表标签（只有活动标签写入 Agent 上下文） |
| `instrument` | `{ source: string; id: string }` | — | 来源 ID + 稳定品种 ID |
| `period` | `KLinePeriod` | — | 初始 K 线周期 |
| `restoreLayout` | `boolean` | `true` | 挂载时是否恢复布局归档里的活动布局 |
| `layoutStorageId` | `string` | — | 布局归档的稳定身份；多标签各自独立 |
| `chart` | 图表配置（见下） | — | 转发给图表组件的图表选项 |

<details>
<summary><code>chart</code> 配置</summary>

`chart` 接受图表组件的 props，但不含 `runtime`、`scriptsEnabled` 与 `symbols`——这三项由工作台自己提供。常用项：

| 配置项 | 类型 | 默认值 | 说明 |
|--------|------|--------|------|
| `settings` | `Partial<ChartSettings>` | — | 图表设置，如 `theme`（`'light' \| 'dark' \| 'auto'`）与 `rendererBackend`（`'webgl' \| 'webgpu' \| 'canvas'`） |
| `timezone` | `string` | `'Asia/Shanghai'` | 时间显示时区 |
| `yPaddingPx` | `number` | `20` | Y 轴上下留白像素 |
| `minKWidth` | `number` | `1` | K 线最小宽度（逻辑像素） |
| `maxKWidth` | `number` | `200` | K 线最大宽度（逻辑像素） |
| `rightAxisWidth` | `number` | `0` | 右侧价格轴宽度 |
| `leftAxisWidth` | `number` | `0` | 左侧价格轴宽度（`0` = 隐藏） |
| `bottomAxisHeight` | `number` | `24` | 底部时间轴高度 |
| `priceLabelWidth` | `number` | `60` | 价格标签额外宽度（用于显示涨跌幅） |
| `zoomLevels` | `number` | `80` | 缩放级别总数 |
| `initialZoomLevel` | `number` | `3` | 初始缩放级别（1 ~ zoomLevels） |
| `indicators` | `ReadonlyArray<{ definitionId, enabled, params? }>` | — | 受控指标实例列表 |
| `legend` | `LegendOptions` | — | 主图图例配置 |

</details>

<details>
<summary>事件与暴露的方法</summary>

| 事件 | 载荷 | 说明 |
|------|------|------|
| `controller-ready` | `ChartController` | 图表控制器就绪后触发一次 |
| `theme-change` | `'light' \| 'dark'` | 生效主题变化时触发 |
| `error` | `Error` | 组件捕获到错误时触发 |

`KlineWorkbench` 的模板 ref 暴露 `getController(): ChartController | null`。

</details>
