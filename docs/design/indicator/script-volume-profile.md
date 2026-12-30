# SVP/PVP 脚本指标与公共时间、明细数据链路

本文规定交易时段成交量分布（SVP）与周期成交量分布（PVP）的脚本归属、数据/时间上下文与输出契约；不覆盖 Core 公共绘图、请求 API 或数据源实现细节。

## 指标归属

- SVP / PVP 只存在于 `packages/script/scripts/svp.ts` 与 `pvp.ts`；分组、自然期合并、价格分箱、涨跌成交量、POC、价值区、预算裁剪与 box/line 调用统一在共享脚本库 `packages/script/scripts/libraries/volume-profile.ts`。
- Core 目录不注册这两个指标，不允许为其新增 Core Layer 或在 paint 内聚合行情；Core 只保留公共绘图对象 API、市场时段配置、跨周期请求取数与主题色解析。
- 指标声明 `maxBoxesCount = 2000`、`maxLinesCount = 2000`；几何与预算细节（自动明细周期、tick 行布局、活动期实时线、阶段回收）见 [自适应成交量分布](../drawing/adaptive-volume-profile.md)。

## 数据流与 SSOT

- Chart 持有的 `MarketSessionRegistry` 传给 `MarketRuntime`，图表几何、脚本请求与工具共用同一份市场时段配置，支持宿主覆盖；中立时段结构定义在 `plot-contracts/src/time.ts`，Core 不维护第二份类型。内置 JSON 画像记录时区、常规/延长时段、年度例外与来源；MT5 等近似画像显式标注近似，不虚构完整经纪商日历。
- 脚本 Request 编译器把请求声明与表达式分离；`request.security` 与 `request.securityLowerTf` 共用这条链路与对齐器。`ScriptExecutor` 向会话级计算行情请求快照，由 `MarketDataService` 提供历史分页与实时尾部；请求返回按主图 bar 分桶、桶内时间升序的明细数组，元组表达式返回多列数组并保留列数以在无数据时仍返回空列，缺口不延续上一根明细。
- 预算常量：单页上限取品种 `capabilities.bars.maxBarsPerRequest`（缺省 `DEFAULT_REQUEST_BARS = 300`）；宿主硬上限 `DEFAULT_INTRABAR_LIMIT = 100000`；`auto` 明细默认预算 `DEFAULT_AUTO_DETAIL_BARS = 20000`（SVP/PVP 的「明细根数上限」参数默认 20000、最大 100000，经 `maxBars`/`calcBarsCount` 传入）。实时明细修订沿现有请求版本/数据修订链路重算。
- 时间上下文随请求快照进入 Worker；原生与 QuickJS 后端及 Core 请求边界调用同一个中立 `timeApi`，QuickJS 不依赖宿主 `Intl`。`time` 可按历史偏移读取，也可查询周期/自定义时段边界；`timeClose`、`timeOpen`、`timeTradingDay`、`timeframe.period` / `inSeconds` / `change` 与 `session` 的常规/盘前/盘后标记由该层提供。自定义时段支持多段、星期过滤与隔夜，IANA 时区承担 DST 规则。

## 输出与诊断

- 横条与背景用 `box.new`，POC/VAH/VAL 用 `line.new`；时间端点经 `xloc.barTime` 绝对时间与公共插值投影。颜色全部使用 `@token:volumeProfile.*`（`up/down/valueAreaUp/valueAreaDown/valueAreaBand/pointOfControl/valueAreaHigh/valueAreaLow/boxBackground`），由通用 Token 解析在当前主题下取色，不把色值塞进脚本。
- 字符串输入的 `value/label` 选项定义在 plot-contracts，参数面板与请求编译共用同一份声明。
- 保留分段、价值区配色、左右位置、背景框、参考线开关与向右延长至首次覆盖价格的既有行为。绘图对象预算按整张 profile 计算（`maxBoxes`），超预算先折让行数（下限 24），仍不足才从最早一期开始削减保留期数，并在控制台记录保留数量；不保留半张分布。直方条宽度按主图根数封顶（80 根）。
- 没有可用低周期明细时脚本明确报错诊断；没有可用更细周期时宿主 `resolveAutoDetail` 抛错。SVP 不声明 minute/hour 可见性白名单，统计周期独立于主图周期；PVP 阶段单位为周/月时附加 POC 标签。

## 边界

当前实现提供 Pine 风格常用时间面，不宣称完整复刻所有 Pine 重载。图表品种与请求品种不同且交易时段不同时，跨品种时间函数还需目标品种上下文才能对齐；这不影响 SVP/PVP 使用当前品种。年度日历覆盖范围外和 MT5 经纪商画像不能解释为完整权威交易日历。脚本数值与请求/时间行为由 Script 包测试（双后端、DST/午休/休市/提前收市、缺失槽位、日线多期、重复运行与空数据）覆盖；像素级验收仍需真实行情与浏览器。
