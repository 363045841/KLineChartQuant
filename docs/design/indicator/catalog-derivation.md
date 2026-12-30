# 指标展示目录的派生

本文规定指标定义注册表、展示目录投影与删除业务分类后的目录/选择器边界；不描述脚本目录生成器的内部实现。

## 注册表是唯一事实来源

- `packages/core/src/engine/indicators/registry/impl/createDefinitionRegistry.ts` 创建隔离的定义注册表，持有 `definitions`、`descriptors`、身份索引、`revision` 信号、`commits` 信号与 `failures` 信号；所有状态在实例闭包内，不存在模块级共享目录缓存。
- 注册表直接接收 `RegistrableIndicator`（完整 `IndicatorMetadata` 定义或带懒加载器的 `IndicatorDescriptor`），不要求装饰器/定义类。`register` 先统一校验身份：`name` 与 `displayName` 归一化后不得被其它定义占用；内置脚本只允许以同一 `source` 重复注册（视为无变化），不允许覆盖或删除；用户脚本可替换自身；替换时清理旧 `displayName`/`name` 独有索引键，保留稳定内部 `name` 供实例关联。
- 注册/替换/注销/`clear`/`dispose` 都会推进 `revision`。写入状态与推进修订在同一 `batch` 中提交（`commitPlans`：先写 definitions/descriptors，再在 batch 内置新 `revision` 与 `commits` 快照）；消费者收到通知时读到的修订号已对应提交后的状态。
- `readDescriptors` / `readIndicatorDescriptors` / `readAlertDescriptors` / `readDefinitions` / `getDescriptor` / `getDefinition` 都读取 `revision()` 建立响应式依赖；`load(names)` 通过目录项保存的 loader 懒加载成完整定义，加载成功后按同一条 register 管线替换目录项并推进修订。

## 展示目录投影

- `controllers/indicatorCatalog/impl/projectCatalog.ts` 的 `createIndicatorCatalog(registry)` 返回 `computed<readonly IndicatorDefinition[]>`：读取 `registry.revision()` 与 `registry.readIndicatorDescriptors()`，把每个 `IndicatorDescriptor` 投影为界面契约。不存在第二份列表数组、`catalogRevision` 或手工数量比较。
- 投影字段：`id = registry.resolveCanonicalId(descriptor)`；`label = displayName`；`name = title ?? displayName`；`description = info`；`source`；`documentIdentity`；`role = descriptor.category === 'main' ? 'main' : 'sub'`；`inputs` 由 `descriptor.defaultInputs` 与 `descriptor.defaultOptions` 合并后按标量值生成（`inputDefs` 提供 title/min/max/step/options/periodInput 展示声明）。
- 目录输出按 role（主图在前）再按 `label.localeCompare` 排序。`createAlertCatalog(registry)` 只投影 `kind === 'alert'` 的目录项，不含角色与 inputs 展示。
- 响应式依赖由读取 `revision()` 自动建立：修订号变化推动 catalog recompute；参数面板与选择器共享同一投影，不各自缓存目录。

## 移除业务分类

- 指标定义、注册元数据、脚本 API、展示目录与选择器不再承载均线/趋势/动量等业务分类字段、分类词汇、显示名称或排序；`IndicatorDescriptor`/`IndicatorDefinition` 只保留来源、主副图位置（`category` → `role`）、搜索关键词（name/description/label）与输入声明。
- `IndicatorMetadata.category` 的类型目前仍声明 `'main' | 'sub' | 'oscillator' | 'volume'`，但目录、布局投影、PaneManager 与 UI 只区分 `category === 'main'`（其余均为副图位置），不把历史取值解释成业务分类。
- 选择器由公共 Navigator 展示收藏、全部指标与用户自定义脚本页面，支持搜索与页面跳转；指标条目不显示业务分类标签。主图/副图位置仍用于过滤合法替换位置与默认放置。
- 内置脚本枚举、编辑器资源与 API 文档由生成器同步；修改目录契约后必须重新生成，禁止生成物重新带回已删除字段。
