# 绘图设置数据流 SSOT（第 8 版）

## 背景

旧实现里同一份配置存在多个入口：填充透明度同时来自颜色 alpha 和 `fillOpacity`；箭头同时来自 `strokeStyle.arrow_*` 和独立的 arrow primitive；延伸在趋势线用 `drawing.extend`、在平行通道用 `params.extend`；文本工具的文字同时来自 `DrawingText` 和 `labels.inside`；样式约束在 `style.ts`、Agent schema 和运行时校验 Set 里各写一份；工具栏标题在 core 和 Vue 里各写一份。

本次收口的目标是：一个属性只有一处声明、一处存储、一处读取，渲染层不再为具体 kind 写分支。

## 决策

### 1. 样式目录是唯一声明源

`DRAWING_STYLE_FIELDS` 描述所有可编辑样式属性（label、group、kind、range/options、default）。`defaultStyleSpec()` 按形状能力从目录选字段；设置面板、默认值和 Agent schema 全部从目录派生。不存在第二份手写 schema 或范围表。

新增 `bold` / `italic`，文字字体只在一个 painter 里拼装；新增正交字段 `arrow: none|start|end|both`，线型只保留实线/虚线/点线。脚本 `LineStyle.arrow*` 在 line API 边界映射为 `arrow` 字段，不在持久化模型里保留第二种表示。

### 2. 填充透明度只在颜色里

删除 `DrawingStyle.fillOpacity` 与 `DEFAULT_DRAWING_FILL_OPACITY`。`withAlpha` / `multiplyAlpha` 是颜色 alpha 的唯一工具，脚本别名和十六进制颜色都支持。Fib 背景带、方向框、盈亏区、选择框的默认透明度都在各自几何里用颜色 alpha 表达。

### 3. 语义颜色进 params，不进 style

日期范围的涨跌方向色是计算值，不再暴露无效的 fill/textColor 控件；多空计划的盈利区/亏损区颜色是 `params.profitColor` / `params.lossColor`。几何不再覆盖用户可编辑的 style 字段。

params 里的平铺颜色字段与 style 颜色在 `projectDrawingsForFrame` 用同一个 `ScriptColorResolver` 解析：脚本别名 `@teal` 和主题 Token `@token:foreground` 都不会原样进入几何或 canvas。

命中检测与帧投影都会调用几何，因此共用同一份解析 `resolveDrawingColors`：几何允许对颜色做 alpha 合成，任何绕过颜色边界的路径都会在 `withAlpha` 处失败。新增调用几何的入口必须先接入颜色边界。

放置手势由形状声明 `placement: 'click' | 'drag'`；`drag` 只允许两个输入锚点，注册表在注册期校验。

### 4. 边界归一化，消费层不兜底

创建/导入时一次性解析 params、补齐 style 与默认延伸；渲染与几何只读归一化结果。延伸统一为 `drawing.extend`，平行通道的 `params.extend` 删除。

### 5. 文字内容是 DrawingText

文本类工具以 `DrawingText.value` 为唯一内容；`labels` 只表示几何元素上的命名标签。`defaultText()` 在归一化边界写入缺省文字。`LabelsField` 的位置与上下侧能力来自 `DrawingLabelTargetSpec`。

### 6. 标签目标 spec

形状的 `labelTargetSpecs()` 声明目标显示名、可用位置、是否支持上下侧和默认目标。`drawingLabels.ts`、设置面板和渲染布局全部消费 spec，不再维护名称表与硬编码默认目标。

### 7. 工具栏分组 catalog

`DRAWING_TOOLBAR_CATALOG` 唯一声明一级菜单、section 的标题与顺序；`DrawingType.group` 指向 section；Vue 只按 id 绑定图标。矩形归形状、箭头归箭头 section、叉线/标注/价格行为/几何/标记各自成组。

### 8. 一次迁移

布局文档版本 7 → 8，数据库加第 6 步。迁移合并：fill alpha、`params.extend` → `extend`、`strokeStyle.arrow_*` → `arrow`、`labels.inside` → `text`、`showLabels` → `showText`、圆弧/曲线的透明填充外观。运行时不存在兼容分支。

## 不变量测试

- 每个 kind 的 `StyleSpec` 字段都来自 catalog，且设置字段路径一一对应。
- 每个 schema 字段路径都能读、写往返。
- Agent 样式 schema key 集合与 catalog 一致。
- 工具栏每个 kind 恰好出现一次，空 section 不渲染。
- 迁移用表驱动覆盖每条旧结构。

## 工具补齐

新增工具通过同一套轨道：叉线 4、文字标注 6、价格行为 3、Fib 族 9、箭头标记 2、印章 2、几何 5、数据型 3。路径/画笔/荧光笔/折线需要可变锚点与自由绘制手势，当前未注册，等交互能力完成后再接入；不保留固定点数或文字占位的假实现。
