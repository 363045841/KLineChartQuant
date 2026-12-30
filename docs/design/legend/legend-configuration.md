# 图例配置

`KLineChart` 的 `legend` 配置只暴露稳定展示语义 `LegendOptions`：`visible?: boolean`。默认由 Core 的 DOM 图例渲染器绘制主图图例；配置写入 chart options 并由状态内核统一持有，渲染器每帧读取配置快照，不维护独立配置缓存。

```vue
<KLineChart :legend="{ visible: true }" />
```

- `visible` 默认开启；只有显式 `false` 时隐藏默认主图 DOM 图例。图例上下文与完整展示行仍会发布，因此外部模板仍能读取完整投影。
- 提供 `#legend` 插槽时，默认主图 DOM 图例关闭，插槽接收 `LegendTemplateContext`（含 `rows` 等字段）并完全由调用方渲染；调用方接受高频 Vue 更新成本。插槽存在与否及 `legend.visible` 都通过 K 线组件的选项更新入口同步到默认渲染器，见 `packages/vue/src/components/chart/KLineChart.vue`。
- 核心投影与行数据规则见 [统一图例管理](legend-manager.md)，DOM 渲染细节见 [DOM 图例与指标悬浮工具条](dom-legend-toolbar.md)。
