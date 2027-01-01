# Architecture Decision Records

One decision per file, `NNNN-kebab-title.md`, never renumbered. Supersede instead of editing an accepted ADR's decision.

Status: `Proposed` → `Accepted` → (`Superseded by NNNN` | `Deprecated`).

| ADR | Title | Status |
|---|---|---|
| [0008](0008-incremental-cross-platform-monorepo.md) | 跨端演进在现有 Monorepo 内增量进行 | Proposed |
| [0009](0009-react-adapter-mounts-core-directly.md) | React 适配器直接挂载 Core | Proposed |
| [0010](0010-mobile-android-webview-shell.md) | Mobile：Android 原生 WebView 外壳承载完整 Vue 工作台 | Accepted |
| [0011](0011-product-ui-framework-web-desktop.md) | Web 与 Desktop 产品 UI 使用同一框架 | Accepted（方案 C） |
| [0012](0012-desktop-bundled-go-connectors.md) | 桌面端随包分发 Go 行情后端 | Accepted |

0001–0007 (product naming, routing, i18n, design tokens, renderer freeze, settings, brand accent) land with the frontend design-system change.

Template:

```md
# NNNN. Title
- Status:
- Date:
- Deciders:
## Context
## Decision
## Consequences
```
