# 足迹作为 K 线显示模式

## 入口与形态

Footprint 不是指标，而是主序列的一种画法：`settings.klineShape = 'footprint'`。数据视图
仍是 `kline`，指标、绘图与自选都不受影响。数据聚合与显示形态解耦，入口只决定是否绘制
足迹层。

## 能力门禁

只有品种声明 `capabilities.footprint.history` 时才允许进入足迹。该能力来自品种目录
（随活动 Buffer 快照发布），不依赖源级探测结果；未加载品种时工具栏保持可选，加载后
按真实能力置灰。`footprintSupported` 是 UI 与图层的唯一能力信号。

## 数据链路

```
K 线 / 可见区间 / 设置
  → FootprintController（能力、档位、需求、轮询）
  → MarketDataService.footprint(spec, { rowSize })
  → FootprintBucketStore（按 bar 覆盖 + 实时替换）
  → projectFootprint → FootprintState.renderState
  → Footprint Layer / 自动价格范围
```

- 历史只请求可见范围内未覆盖的收盘 bar；`ranges` 使用图表自己的 bar 边界。
- 单循环优先补齐可见历史（升序、小批）；覆盖完再按固定间隔刷新当前 bar，历史在途时实时让位。
- 需求随平移/缩放变化，右边缘取下一根 bar 的起点，不再漏掉最右一根柱。
- 数据层与控制器都不持有成交缓冲，也不再创建足迹 Worker。

## 设置

`DEFAULT_SETTINGS` 提供分行方式、振幅周期、目标行数、每行跳数、不平衡倍数、展示口径
与 Volume / Delta / Bid Ask 文本模式。分行方式控制档位宽度，修改会重建数据序列；
展示口径与文本模式只影响投影，不重新请求。

## 渲染

足迹使用 `role: 'overlay'` 与 `RENDERER_PRIORITY.OVERLAY`，成交行、档位数字和 Delta
统一画在 `overlayCtx`；主图 Canvas2D 在底层，GPU K 线与主体在中间，覆盖层在最上。
Bid 左、Ask 右，两侧共用可视区数值上限；列级统一字号保证整列同显同隐。自动价格范围
并入足迹档位，手动轴范围与比较叠加保持原规则。

## 验证

- 缓存：覆盖去重、实时替换不写覆盖、内容未变不发布、失败重投。
- 控制器：能力门禁、平移需求、右边界、当前 bar 轮询、档位切换重建。
- 渲染：价格行裁切、DPR 像素对齐、整列文字布局。
- 真实 Connector：足迹成交额与同一根 K 线 `turnover` 对齐。
