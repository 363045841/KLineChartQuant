# 足迹作为 K 线显示模式

## 入口与形态

Footprint 不是指标，而是主序列的一种画法：`settings.klineShape = 'footprint'`（`FOOTPRINT_SHAPE`）。数据视图仍是 `kline`，指标、绘图与自选不受影响。数据聚合与显示形态解耦，入口只决定是否绘制足迹层。

## 能力门禁

只有品种声明 `capabilities.footprint?.history === true` 时才允许进入足迹。能力来自品种目录（随活动 Buffer 快照发布），不依赖源级探测结果；未加载品种时能力未知、入口保持可选，加载后按真实能力置灰（`footprintSupported` 是 UI 与图层的唯一能力信号，`KLineChart` 用它将 `footprint` 加入形态菜单禁用值）。

## 数据链路

```
K 线 / 可见区间 / 设置
  → FootprintState（能力、档位、需求、renderState）
  → FootprintController（序列生命周期、历史补齐、当前 bar 刷新）
  → MarketDataService.footprint(spec, { rowSize })
  → FootprintBucketStore（按 bar 覆盖 + 实时替换）
  → projectFootprint → FootprintState.renderState
  → Footprint Layer / 自动价格范围
```

- 历史只请求可见范围内未覆盖的收盘 bar；`ranges` 使用图表自己的 bar 边界，右边缘包含最后一根 bar 的结束时间（下一根起点或周期步长推算）。
- 单循环优先补齐可见历史（升序、按批），覆盖完再按固定间隔刷新当前 bar；历史在途时实时让位。
- 需求随平移/缩放变化由 `FootprintState.demand` 推导；数据层与控制器都不持有成交缓冲，也不创建足迹 Worker。
- 渲染层只消费 `renderState`，显示口径与文本模式切换不重新请求数据。

## 设置

`DEFAULT_SETTINGS` 提供分行方式、振幅周期、目标行数、固定跳数、不平衡倍数、展示口径与 Volume / Delta / Bid Ask 文本模式；默认值来自 `FOOTPRINT_DEFAULT_PARAMS`。分行方式控制档位宽度，修改会重建数据序列；展示口径与文本模式只影响投影，不重新请求。

## 渲染

足迹使用 `role: 'overlay'` 与 `RENDERER_PRIORITY.OVERLAY`，成交行、档位数字和列脚 Delta 统一提交到 Scene 的覆盖层目标；主图带在底层，覆盖层按 z 排序在最上。Bid 从柱中心向左、Ask 向右延伸，两侧共用当前可视区的数值上限；列级统一字号决定整列文字显隐。自动价格范围并入足迹档位，手动轴范围与比较叠加保持既有规则。
