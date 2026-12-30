# 价格轴刻度类型词汇表

## 契约

`packages/core/src/foundation/types/scaleType.ts` 是价格轴刻度类型的唯一词汇表，用 `as const` 对象承载取值并派生字符串联合：

```ts
export const ScaleType = { Linear: 'linear', Log: 'log', Percent: 'percent' } as const
export type ScaleType = (typeof ScaleType)[keyof typeof ScaleType]

export const AXIS_TYPE_NONE = 'none' as const
export type AxisType = ScaleType | typeof AXIS_TYPE_NONE
```

- 所有坐标模式（`linear`/`log`/`percent`）的类型派生与运行时比较都引用这里的常量；业务代码不散落刻度字符串字面量。新增类型只需改本文件，`Record<ScaleType, ...>` 分派由编译器强制补齐。
- `scale`、`engine`、`foundation/config` 与 plugin 契约都从本文件派生/导入 `ScaleType`；`ScaleMode` 仍从 `scale/index.ts` 导出，公共导出面不变。
- `AXIS_TYPE_NONE` / `AxisType` 表达“右轴不显示”的轴类型语义，与价格刻度类型是两组取值，但共用同一词汇表文件。
- 测试中的 `'log'`/`'linear'`/`'percent'` 字面量作为公开字符串契约锚点保留，用来防止常量取值被误改。

## 分层

`foundation/types/` 是最底层领域词汇（与 `chartPeriod.ts` 同层），`scale`、`engine`、`foundation/config` 均可依赖它，无循环依赖。headless `scale/impl/createPriceScale.ts` 与 `engine/scale/impl/scale_Y/priceScale.ts` 是两套职责不同的价格坐标实现，词汇表不要求合并它们。
