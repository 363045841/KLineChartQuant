# 指标规范 ID

本文规定指标定义身份、展示名索引与规范 ID 解析的当前契约。

## 身份字段

| 定义来源 | 规范 ID | 展示字段 |
| --- | --- | --- |
| 原生定义（`source !== 'script'`） | `displayName` | `displayName`，可附带 `title`、`info` |
| 内置脚本 | 宿主/定义装配分配的稳定内部 `name`（`IndicatorDefinition.id` 或回退到脚本文本名） | `displayName`（脚本名）、可选 `title`、`info` |
| 用户脚本 | 宿主分配的稳定文档身份 `name`（不随改名变化） | 可编辑的脚本名、`title`、`info` |

- `createPlotIndicatorDefinition(definition)` 把中立定义转换为 Core `IndicatorMetadata`：内部 `name = definition.id ?? definition.name`，`displayName = definition.name`，保留 `title/info/position/format/inputs`；副图 `defaultPaneId = sub_<internalName>`，主图 `main`；`getRendererName` 返回 `${internalName}_${paneId}`；`category` 由 `position === 'main'` 决定。脚本的 `id/name` 展示名可编辑，但内部身份稳定。
- 注册表（`createDefinitionRegistry`）用内部 `name` 归一化后（`normalizeIndicatorId`：trim、小写、去掉非字母数字）作为 key 保存定义/目录项，并为 `name` 与 `displayName` 建立 `identityIndex`；查找 `getDescriptor / getDefinition / resolveKey` 同时接受内部名与展示名（大小写与标点归一化）。注册前校验新 `name`/`displayName` 未被其他定义占用；替换定义时清除旧定义独有的身份索引键，防止旧展示名仍命中该定义。
- `resolveCanonicalId(descriptor)`：脚本定义返回 `descriptor.name`；原生定义返回 `descriptor.displayName`。`resolveDefinitionId(nameOrDisplayName)` 先用注册表查找描述符，再返回规范 ID；输入看起来像内部名/展示名，但用户名冲突或找不到时可能回退：`resolveKey` 在 identityIndex 未命中且描述符表存在规范化 key 时也可返回该 key，未找到则返回 `undefined`。UI、布局/模板和 Agent 接口统一使用规范 ID 引用定义。
- 内置脚本只读：同身份重复注册只有在内置源码身份一致时视为无变化，不能覆盖或注销；用户脚本可替换自身，展示名变更不影响既有实例：实例 `indicatorId` 及布局/模板持久化的均为稳定规范 ID。每次添加仍分配独立 `instanceId` 供实例状态、窗格、对象树与渲染投影寻址（见 `indicator-instance-render-binding.md`）。
- 图表运行时以定义的内部 `name`（规范 ID）构造计算请求 `definitionId`；`calculationKey` 由 `definitionId + inputs` 生成（计算中枢再拼数据 feed 身份形成全局键），用于去重与结果存储；定义到计算端口的解析由会话级定义仓库完成。
- `source: 'native' | 'script'` 只表示定义来源，不是业务分类；目录不维护均线/趋势/动量等业务分类字段。
