# 绘图磁吸候选模型

本文规定绘图落点吸附的候选来源、坐标空间、选择规则与写回语义；自适应的值吸附不属于 Shift 锁角（方向约束见 [angle-lock.md](./angle-lock.md)）。

## 定位与来源

磁吸是**值轴吸附**：候选在同一 Bar 中心 X 上提供可写回的价格；少数时间锚点候选额外提供绝对时间。候选之间只比较屏幕距离，不区分图形种类。

| 来源 | 产出的值 | 数据出处 |
| --- | --- | --- |
| OHLC | 当前 Bar 的 high / low / open / close | 适配器 `getData()`（当前行情） |
| 图元的线 | Bar 中心 X 处线段的 Y | committed 层帧投影收集的 `snapLines` |
| 指标值 | 该指标在当前 Bar 的标量 plot 值 | 指标渲染状态快照 |

- 图元线来自 `DrawingFrameProjection.snapLines`（帧投影计算几何时顺手收集）；射线、延伸线、fib 各档位等有效范围由既有几何决定，磁吸不重复实现；中点/边沿不是独立候选，按线求交覆盖。
- 线段水平时帧投影携带锚点原始领域价格，写回不经过 `yToPrice(priceToY(price))` 浮点回环；其它线段与指标值价格由 Y 反算（派生值）；OHLC 为原始值；时间锚点保存候选引用的绝对时间；创建落点与跨周期显示统一采用 [绘图锚点契约](./drawing-anchors.md) 的最近槽位规则。

## 坐标空间

磁吸内部只有一套坐标：**Pane 局部逻辑像素**。容器局部到 Pane 局部的换算只在 `resolveDrawingPointer` 入口发生一次；`DrawingPointerAnchor`、候选、手柄与命中测试同处一个空间。`priceToY` / `yToPrice` 本身是 Pane 局部，候选与落点之间不需要偏移。

## 选择规则

1. **距离**：点候选按二维距离（`hypot`），值线只比 Y 距离，时间锚点只比 X 距离。
2. **档位**：weak 半径 8px、strong 半径 24px（`MAGNET_RADIUS_WEAK` / `MAGNET_RADIUS_STRONG`）；两档都按半径过滤，候选集合不随档位变化，strong 不是无限吸附。
3. **同距离**：先比来源优先级（图元线与指标值均优先于 OHLC），再比候选稳定 `id`，结果不随遍历顺序漂移。
4. **X 落点**：命中候选自带时间时使用候选的 X；否则 X 落 Bar 中心，由公共坐标接口解析；无法解析时不生成替代吸附位置，普通落点仍经过同一坐标接口。

## 排除与修饰键

- 候选源只读 committed 层投影；拖拽中的图元不会用 session overlay 几何吸到自己。拖拽方再按 `excludeDrawingIds` 补充排除本次参与拖拽的全部图元（例如整组选中一起拖动）。
- 整线/整组拖拽是位移增量语义，没有单一落点，不参与磁吸（`resolveDragMagnet` 对 `target.type === 'all'` 返回空）。
- 修饰键由 `DrawingInteractionController.resolvePlacementModifiers` 统一映射：Shift 启用锁角且磁吸让位（无参考点时仅关闭磁吸）；Ctrl/Meta 取反磁吸（off → strong，weak/strong → 关闭）；无修饰键按当前档位。`resolveDrawingPointer` 中锁角在场时跳过磁吸。

## 反馈与依赖

- 命中点在会话层投影为一枚 `point` 原语（`createSnapIndicatorPrimitive`），位置即磁吸结果本身，颜色取主题交互标记 Token；只走会话覆盖，不写 kernel/历史。
- `magnet/` 纯模块不依赖文档、指标或工作区状态：坐标/数据来自 `DrawingViewportPort`（`getCoordinates`、`getData`），候选来自 `MagnetSnapSources`（`getLines` / `getIndicatorValues` 两个已提交层查询）。依赖方向：`interaction` 负责档位、修饰键、排除集合与命中反馈会话态；`geometry` 负责坐标换算、调用磁吸并写回领域值；`render/frame` 提供 committed 层 `snapLines`。
