# 布局级指标收藏

本文规定指标收藏的状态归属、持久化与界面消费契约；不覆盖指标实例启停或模板。

## 唯一数据源与写入

- 收藏集合的唯一运行时来源是 `kernel.indicator.readonly.favoriteIndicatorIds`（`createIndicatorState` 的顶层信号，跨数据视图共享）。
- 收藏记录规范指标定义 ID（`indicatorId`）；`setFavorite(indicatorId, favorite)` 通过 `definitions.resolveDefinitionId(nameOrDisplayName)` 解析为规范 ID（脚本内部稳定名或原生 `displayName`，见 [指标规范 ID](./indicator-canonical-id.md)）；未知定义或警报脚本直接忽略。重复收藏/取消为无操作；收藏保持插入顺序。
- `restoreFavorites(ids)` 在恢复布局时规范化旧身份（能解析则转规范 ID，不能解析则保留原值），并去重。
- 收藏写入不修改指标实例列表、当前布局窗格或 `configRevision`（不触发计算/重渲染），也不加载指标实现；所有写入只经指标状态 Action。Controller 暴露只读信号 `favoriteIndicatorIds` 与唯一动作 `setIndicatorFavorite(indicatorId, favorite)`。

## 布局持久化

- `LayoutDocument.favoriteIndicatorIds?: string[]` 是该状态的布局级持久化快照；导出、布局保存/切换/复制/删除与自动保存复用现有布局链路，不新增浏览器存储或 UI 缓存。
- 旧布局文档省略该字段时恢复为空数组；新布局默认初始化为空。两个数据视图共享当前活动布局的收藏；切换布局时随布局文档恢复目标收藏。

## Vue 共享层

- `useIndicatorFavorites` 只把 `controller.favoriteIndicatorIds` 投影为 `favoriteSet`（computed Set）并提供 `toggleFavorite(indicatorId)`（调用 `setIndicatorFavorite`），不保存本地副本。
- `useIndicatorSelectorModel` 把收藏、全部指标和用户自定义脚本投影为公共 Navigator 页面：条目来自 `createIndicatorCatalog` 的 `available` 集合；收藏页只过滤 `favoriteSet` 命中的条目，取消收藏后 computed 立即移除；收藏操作不改变指标开启状态。
- 搜索、页面跳转与返回由统一 Navigator / History 层负责，选择器不自建历史或搜索状态。
