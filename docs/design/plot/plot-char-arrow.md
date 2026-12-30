# Char 与 Arrow Plot

Char、Arrow 与 Line、Histogram、Points、Shape 等所有 Plot kind 使用同一份共享契约、`PlotCollector`/`projectPlots`、`IndicatorSeries` 和通用 Plot Layer；不增加脚本专用渲染或标记 Layer。

## 空值与颜色语义

- `plot.*(null, name)` 主动留空当前 bar；未调用的位置同样为空位；再次输出 `null` 清除先前点。`NaN` 表示无效计算结果，采集时过滤为空位；`Infinity` 触发执行错误。布尔只允许用于 Shape/Char：`true` 收敛为 1，`false` 为 `null`；Arrow 仅接受数值或 `null`。
- 颜色使用 CSS 字符串或主题色别名；每 bar 可覆盖图形色与文字色，`textColor` 缺省取图形色并在采集时物化到 `MarkerPoint`。

## Char

Char 与 Shape 共用 `MarkerOptions`、定位、字形包围盒与文字绘制。字符与附加文字整轮固定，颜色可逐 bar 覆盖；字符允许空字符串（只显示附加文字）或单个 Unicode 码点，多码点直接拒绝，缺省为 `★`。相对定位过滤 0，`absolute` 的 0 是有效价格。文字支持换行。

## Arrow

Arrow 仅接受数值；正值在 bar 下方绘制向上箭头，负值在 bar 上方绘制向下箭头；0、`NaN` 和缺失点不绘制。

- 长度按整条已加载序列的最大有限绝对值 `M` 归一化：`height = clamp(maxHeight × |value| / M, minHeight, maxHeight)`，`minHeight = maxHeight × 0.1`；全零序列不产生箭头。新数据改变 `M` 时重新投影；横向滚动与缩放不改变 `M`。
- 高度与尺寸使用 CSS 逻辑像素，`ShapeSize` 决定最大高度（auto 50、tiny 20、small 30、normal 40、large 60、huge 90）。DPR 沿用现有画布变换。
- 外观由现有 `ZoomLevel`/`zoomLevelCount` 选择：进度 `< 5%` 使用细线模式，其余使用实心模式；缺少缩放上下文时使用实心模式。两种模式各有一组固定头部尺寸：实心头半宽 4px（宽 8px）、高 `4√3px`、杆半宽 2px（宽 4px）；细线头半宽 1.5px（宽 3px）、高 `1.5√3px`、描边宽 1px；头部保持等边且不随数值/总长变化。请求高度短于头高时总高托底到头高，实心箭头退化为完整三角头。
- 几何先以「尖端为原点、尾端朝下」构造，再统一居中并翻转：实心头与矩形杆共用闭合轮廓一次填充；细线头为开放两段折线，杆线从尖端贯通尾端，两条路径一次描边。实际总高进入包围盒，`abovebar`/`belowbar` 将尖端保持在 bar 外侧，杆身向外延伸。
- 默认值只在 `createPlot` 组装时补齐：`colorUp`/`colorDown` 缺省使用 Plot 公共 `color`；尺寸缺省 `auto`。无效的选项在声明校验阶段拒绝，渲染阶段不回退。
- Arrow 不参与价格轴范围与填充；Char 与 Shape 仅 `absolute` 定位参与价格轴范围，非绝对定位的 Char 不参与填充边界。
