# Vue 完整工作台交付

唯一对外发布的包是 `@363045841yyt/klinechart`（`packages/vue`，AGPL-3.0-or-later），其余 workspace 包保持私有。Vue 是外部 `peerDependencies`（`^3.4.0`）；内部包的运行时代码、类型声明与页面资源随产品交付，产品包的依赖声明不得引用未发布的 workspace 包。

## 入口与组装

`KlineWorkbench` 是完整界面的唯一组装入口，源码 preview 只挂载它并增加外围调试工具。行情连接和持久化由宿主通过 `marketDataContext` 注入；`chart` 透传底层 `KLineChart` 配置；组件暴露 `getController`、`openSettings` 并通过 `controller-ready` 事件提供控制器。

```vue
<script setup lang="ts">
import { KlineWorkbench } from '@363045841yyt/klinechart'
import '@363045841yyt/klinechart/style.css'
</script>

<template>
  <div style="height: 700px"><KlineWorkbench /></div>
</template>
```

- 默认属性：`agent: true`、`scripts: true`、`initialAgentPanelOpen: false`（初始收起）、`restoreLayout: true`、`agentContextActive: true`。这些开关在挂载时决定功能集合；修改开关应重新挂载工作台。
- 关闭 `scripts` 时不启动脚本执行 Worker，也不下载编辑器与脚本实现分块；开启时在挂载图表前准备内置指标脚本服务。编辑器组件、语言服务与独立编辑器窗口在使用时按需加载。
- 高级 Agent API 位于同一包的 `./agent` 子入口，避免基础入口静态引用浏览器 Agent；另有 `./workspace-tabs` 子入口与 `./style.css`。
- 工作台公共 CSS 按分块构建并汇总，共享控件与上层定制不依赖源码开发时的样式注入顺序；工作台对基础控件的覆盖使用更具体选择器。共享控件与完整工作台的样式顺序反转后必须保持相同计算样式和像素。

## 许可证与产物

完整产品包含 AGPL 脚本模块，产品按 AGPL-3.0-or-later 交付；内部 Apache 模块保留原许可证。产物附带 `LICENSE`、模块许可证与第三方声明文件；`dist` 包含运行时、类型声明、样式与独立编辑器页面资源。

独立编辑器页面保持自包含 JS/CSS，作为独立资源发布并通过构建器生成的 URL 按需加载（`packages/vue/vite.config.ts` 的 editor page assets 插件）；语言服务在编辑时独立启动。

## 构建、打包、验证与发布

| 命令 | 职责 |
| --- | --- |
| `pnpm build:product` | 依次构建 plot contracts、script、script-server、core、option-data-client、script-chart、agent-runtime、script-editor 与 Vue 产品包 |
| `pnpm pack:product` | 校验产品包不依赖未发布 workspace 包、release tag 与产品版本一致，生成 `artifacts/product/*.tgz` 与 `manifest.json` |
| `pnpm test:product` | 在隔离临时目录安装 tarball，检查公开类型、生产构建、浏览器渲染、资源交付与源码/打包截图一致性；成功时写 `artifacts/product/verified.json` |
| `scripts/publish-product.mjs` | 校验 `verified.json` 与 `manifest.json` 的名称、版本、sha256 及 tarball 摘要一致后才上传该 tarball |

- 内部包版本不要求与产品包同步；产品版本以 `packages/vue/package.json` 为准。
- 脚本执行 Worker 必须是自包含构建产物（包含 QuickJS 动态实现），不依赖运行期再解析预构建 Worker 内的相对动态 import；产品构建可重新定位 Worker URL，但不能依赖递归发现这些引用。消费验收必须实际运行默认脚本并验证编辑器/脚本路径，不能只断言 Worker 启动。
- 隔离消费夹具（`scripts/fixtures/vue-product`）注册同一份历史/增量数据源，使用 Canvas 后端与减弱动画，在相同浏览器、字体、数据、尺寸与独立存储下对比源码与打包工作台；截图前移开鼠标并等待布局保存完成。禁用功能场景断言无 Worker、无编辑器入口且不下载功能实现分块。
- 发布后的回读验收独立于发布链路：`e2e/product-consumer` 不加入 workspace，只从 registry 安装已发布版本并挂载 `KlineWorkbench`；`.github/workflows/verify-published.yml` 在 `release.yml` 完成后按 tag 推导版本自动执行，也支持手动指定版本，检查类型、构建与 Chromium 运行。它只能事后报警/记录结果，不能阻断已经完成的上传。

## 宿主数据边界

宿主行情只允许通过数据源注册与 `marketDataContext` 注入；公开控制器不提供行情数组注入或恢复请求器的方法，创建选项也不接收行情数组。完整契约见 [数据源 API](../../market-data/data-source-api.md)。
