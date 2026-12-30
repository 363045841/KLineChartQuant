# 渲染器可见性投影

## 声明式来源

`ChartStateKernel.activeRenderers$` 是受管 Scene Layer 可见性的声明式来源；每个条目包含渲染器名称与 `layerId`。`installLayerVisibilityProjection` 安装唯一 effect：计算期望的 layerId 集合，结合系统对象隐藏状态调用 `scene.setLayerVisibility`，变化时递增对象树 revision 并 `scheduleDraw`。它只写 `visible`，不安装或移除 Layer。

投影范围由 `CHART_VIEW_DEFINITIONS[dataView]` 与状态派生：

- `systemLayers`：K 线视图为 `candle`、`extremaMarkers`、`lastPriceLine`、`lastPriceLabelRegistrar`；分时与五日分时只有主序列 `candle` 层。
- 活动指标实例：仅当定义声明支持当前 `dataView`（`dataViews` 未声明时只支持 K 线；声明 `timeshare` 同时覆盖五日分时）才解析其 renderer 名称（data/scale/title 等）。
- K 线原生比较层：仅 `KLine` 且比较功能激活时加入。
- 足迹层：足迹功能启用时加入。
- 市场轮廓层：仅 `KLine` 且 `settings.volumeProfileMode` 非 `undefined` 且非 `'off'` 时加入。

## 生命周期归属

- 指标 Plugin 的资源安装、配置与卸载由 `ChartIndicatorManager` 与 `SubPaneManager` 负责；系统对象层由系统对象管理（`createSystemObjects` / `createPriceSeriesLayers`）挂载和迁移；`TimeShareMode` 只修改业务状态并派生视图定义。
- 没有 manager 直接改 Scene 可见性；运行时资源生命周期与状态驱动的可见性分离。插件工厂不得在 `computed()` 中运行。
- 指标 metadata 暴露纯渲染器名称解析器，scale 名称使用插件真实的 `indicatorKey` 约定，不维护另一套 `_scale_` 命名映射。

## 最新价与分时模式

最新价虚线由 `createLastPriceLineLayer` 以 `plugin:lastPriceLine` 挂在主序列价格 Pane 的 overlay 层带；最新价价签由轴标签模块 `collectLastPrice` 生成，只在 K 线视图且价格序列轴可见时产出。`CHART_VIEW_DEFINITIONS[ChartDataViewId.KLine].systemLayers` 声明 K 线专属系统渲染层，分时与五日分时的系统层只有主序列层，因此分时视图不会启用任何最新价 renderer；不在绘制体内用模式条件切换可见性。

图例上下文只在 K 线视图渲染 `currentBar`（O/H/L/C/Vol 行），分时视图不渲染。
