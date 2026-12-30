# 控制器领域标识来源

`ChartController` 的初始化、销毁回退与领域命令使用引擎已有的领域标识，避免与运行时默认值分叉。本文列出这些标识的唯一来源；修改相关入口时必须引用同一常量，不复制字符串或建立第二份默认值。

| 用途 | 唯一来源 | 说明 |
|------|----------|------|
| 默认绘图工作区 | `ChartWorkspaceId.KLine`（`foundation/types/chartView`） | 与工作区快照、绘图投影和状态恢复使用同一工作区 ID |
| 默认/空绘图工具 | `CURSOR_DRAWING_TOOL_ID`（`engine/drawing/interaction/types`） | 绘图状态初始化、重置、销毁回退与 `ChartDrawingFacade` 空值处理共用 |
| 主图 Pane 身份 | `MAIN_PANE_ID`（`engine/pane/types`） | 与 Pane 布局、布局默认工作区和系统价格 Pane 初始位置共用；区别于表示“渲染到所有 Pane”的渲染层常量 `GLOBAL_PANE_ID` |
| 指标角色 | `INDICATOR_ROLE`（`engine/state/indicatorRole`，经控制器契约导出） | 角色类型由同一组运行时取值推导，不另定义字符串联合 |
| 控制器挂载校验错误 | `CONTROLLER_ERROR_CODES.CONFIG_INVALID`（`errors.ts`） | 错误码协议值保持不变；入参或挂载环境不合法时抛出 |

这些标识只统一来源，不改变已有字符串协议值、销毁后方法的回退返回值或公开导出名。
