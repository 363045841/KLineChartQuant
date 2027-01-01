# KLineChartQuant — Agent Guide

## 工作流要求

- 一次把要改的文件全改完:在一次消息中编辑所有要修改的文件,不要思考一段编辑一段,那是很耗时的 Agent 工作流.
- 对于耗时任务,请使用轮询,而不是 sleep 一个很大的值.

## CodeGraph

- 理解或修改代码前先查 CodeGraph:`codegraph_explore` 一次拿到相关符号的源码、调用链(含 grep 跟不到的动态分发)和影响范围;等价 CLI 是 `codegraph explore "<符号或问题>"`.
- 工具不在初始列表里时先用 `search({ query: 'CodeGraph' })` 取准确路径再调用,禁止臆测或拼装工具名,禁止以"工具不存在"为由放弃.
- 只有 CodeGraph 未索引的内容才退回 grep/read;仓库内搜索一律 `git grep`(含未跟踪文件加 `--untracked`),禁止 `Get-ChildItem`/`Select-String` 递归扫盘.
- 启动子代理必须在提示词中要求其优先使用 CodeGraph MCP.

## 硬禁止

- **禁止冗余字段**:类型、契约、状态和配置中不得出现不承载独立语义或可由其他字段推导的字段.
- **禁止命名漂移 / 语义漂移**:同一概念必须保持唯一名称、唯一定义和唯一语义;不得让多个名称表达同一概念,也不得让同一名称在不同位置产生语义偏差.
- **禁止契约二次定义**:不得重复定义已有的同构类型、接口、schema 或映射;优先复用既有契约.
- **禁止冗余状态 / 影子状态 / 重复派生**:不得维护多份状态、影子缓存或重复派生逻辑;派生值只能来自单一事实来源.
- **禁止反向数据流**:派生值、可用性结论或缓存结果不得回写到源状态;一个状态变化不得反过来清空、改写或拒绝修改另一个独立状态.源状态只由用户显式命令写入,有效值、可用性和关联选择只能通过读取时的共享派生逻辑计算,并允许陈旧偏好由派生层自然忽略.
- **UI 文案克制**:界面只写动作名称、当前状态或必要的不可逆后果;禁止解释功能、实现机制、数据如何保留/恢复,禁止复述标题和控件本身.控件能自解释的就不加说明文字;提示不超过 8 个词,没有必须告知的错误风险就删除.
- **禁止散落样式 / 二次定义 UI 规格**:按钮尺寸、圆角、图标尺寸、间距等视觉规格必须有唯一共享实现,禁止在组件里用局部选择器覆盖原语内部样式.
- **禁止依赖中间状态**:不得读取未提交、半完成或相关写入不一致的中间状态;状态变更必须原子提交或基于完整快照;确需中间态时必须显式建模并定义收敛路径.
- **禁止治标修复 / 架构漂移 / 半迁移中间状态**:问题必须在数据流最顶端解决,不得沿传递链路持续修补;重构必须一次收敛,不得保留并行旧路径、未完成迁移路径、临时兼容通路或两段式兼容改法;不得留下架构债,保持代码可读可维护、不复杂化架构、不炫技.
- **禁止妥协修复 / 局部修补**:实现存在结构性缺陷时,不得局部加守卫、兼容层或临时分支;应直接整块重写相关实现,一次收敛到正确设计.
- **禁止无意义兜底 / 静默降级 / 消费层补数据 / 延迟归一化**:数据必须在产生、写入或边界进入时完成校验、归一化和完整化;消费层不得通过回退、默认值、猜测或兼容转换补数据;核心不变量缺失时必须显式失败,不得用无意义的 `??`、默认值或 fallback 掩盖非法状态.
- **禁止忽略变更传播**:命名、契约或行为变化必须同步更新调用方、测试和文档;文档不得与实现矛盾.
- 禁止隐式副作用:状态写入显式接收目标状态,不在读取路径上改值.
- 不要在重构后跑测试的时候为之前的遗留测试反复拟合重构后的代码行为, 直接重写测试即可.
- 做 PR 时:
  - 禁用 `/goal` 命令.
  - PR 说明写进临时文件.
  - 不一次写一大堆代码而不给用户手动测试的机会.
  - 不长时间自行收敛相当宽泛的问题而不交贡献者亲自测试.
  - 不在小问题上引入严苛校验,那会让链路难以维护.
  - 未经确认不围绕自己 MOCK 的数据开发或重构.

## Committing

- 提交先用 `skill("commit-message-generator")` 加载 `.opencode/skills/commit-message-generator/SKILL.md`,以生成 Conventional Commits 信息.
- PR 说明覆盖整个分支的全部提交,而不是只描述最后一个 commit.
- 只有用户明确要求时才能提交.

## Monorepo

pnpm workspace at `packages/*`。唯一对外发布包是 `packages/vue`(`@363045841yyt/klinechart`),其余包均为私有实现模块,发布名 = 目录名加 `@363045841yyt/klinechart-` 前缀。内部包不发布,Vue 产品包内联内部运行时代码与声明,Vue 本身保持外部 peer。`KlineWorkbench` 是源码 preview 与消费项目共用的完整工作台入口,高级 Agent API 在同一包的 `/agent` 子入口。构建、打包与验收命令见 Commands。

## Commands

| Command | What |
|---------|------|
| `pnpm lint` | Biome 检查(`biome check .`,含 lint + format + import 排序);`pnpm lint:fix` 自动修复 |
| `pnpm format` | Biome 格式化(`biome format --write .`) |
| `pnpm build:packages` | 发布构建的唯一入口;root `vite.config.ts` 的 library entry 已失效,不要用 |
| `pnpm type-check` | 用 `vue-tsc --noEmit -p <tsconfig>` 逐个检查 `tsconfig.app.json` / `tsconfig.node.json` / `tsconfig.vitest.json`,不用 `tsc`,不用 `--build` |
| `pnpm test:unit` | root 测试(packages 被排除);跨包测试用 `pnpm test:packages` |
| `pnpm docs:generate` / `pnpm docs:check` | 生成 / 校验 README |

## 数据源

本地行情后端在同级目录:`GoTDX-Connector`(TDX)、`Binance-Connector`(现货 K 线 / 逐笔成交)、`Baostock-Tradingview-Connector`(BaoStock / TradingView)、`KCQ-MT5-connector`(MT5,需 Windows + 已登录终端)、`KCQ-THS-connector`(同花顺 A 股/指数/ETF/期货/期权**日线**,需 API Key)、`KCQ-USStocks-connector`(美股,需 Massive 与 Finnhub API Key,常规盘分钟与日/周/月线).后三者不纳入 `-c all`,需显式指定.安装 `pnpm setup:backends`,启动 `pnpm dev -c <name>` 或 `pnpm connector <name>`,涉及后端时先读对应仓库的 `AGENTS.md`.

## 测试

- **类型是契约,不是障碍.**禁止用 `as` / `as unknown as` / `any` / `@ts-nocheck` 绕过类型检查;契约加字段,替身缺成员必须在编译期暴露.
- **单一事实来源,复用优先.**同一份构造、替身、常量、映射只能有一处实现;用例只声明差异.
- **表驱动优先,只留有价值的用例.**能用参数表表达的用例一律用 `it.each`;无意义、低价值或与其他用例重复的用例不要保留,能合并的合并.
- **测试验证功能,不验证缺失.**用例断言可观察的正向行为(输出、状态转换、错误拒绝、副作用边界);禁止保留只为证明某控件、分支或实现不存在而存在的断言(如"没有保存按钮""不再渲染取消/确定""不包含某 class 或提示文案").删除功能时直接删除对应测试,不保留"墓碑断言";守卫、校验失败、安全转义等确需验证"不发生副作用"的用例,应断言具体的拒绝结果或未产生的副作用.
- **测试代码与生产代码同权.**测试同样受类型检查和门禁约束,不得靠关闭检查换取"能跑";不许引入脆弱的 MOCK.
- **禁止测试分层错位.**按被测对象选择测试层级和环境;纯逻辑测试不得依赖 UI/DOM 环境,不得通过改写全局环境来迁就测试.
- 日期测试依赖 `TZ=Asia/Shanghai`;Windows 本地失败时先设 `$env:TZ='Asia/Shanghai'`.

## Code Conventions

- **Formatter / Linter**: `biome` 只在提交前跑一次;编辑和验证改动期间一律不跑,只读的 `biome check` 也不例外,改动是否正确由类型检查和测试证明.
- **Imports**: 跨目录导入用 tsconfig 的 `@/` 别名(`@/engine/*`,`@/foundation/*`),避免 `../../../`.
- **Decorator transform**: Babel(`@babel/plugin-proposal-decorators`,`version: '2023-11'`),不是原生 TC39 decorators.
- **Vue bindings signal bridge**: 用 `shallowRef`(不是 `ref`),core signal 值不可变,深代理会破坏 `Object.is` 的引用相等.
- **Controller factory injection**: Vue 包在 import 时执行 `__setControllerFactory(createChartController)`,测试在 setup 里用 `__setControllerFactory(null/mock)` 覆盖.
- **Generated files**: `components.d.ts` 由 `unplugin-vue-components` 生成,dev server 启动时重新生成.
- **Vue SFC composable extraction**: 逻辑一律抽到 composable(`useXxx`),不在 `<script setup>` 里耦合业务逻辑.
- **响应式来源归数据所有者**: 消费层只订阅所有者提供的响应式派生来源,不得手工枚举依赖或用无关信号制造隐式刷新.
- **Semantic module layout**: 有独立职责的功能模块用类似 Java 的分层目录,`<module>/types.ts` 放对外契约与依赖接口,`<module>/impl/` 放实现,只测该模块时用 `<module>/__tests__/`;`types.ts` 不得依赖同模块 `impl/`,调用方优先依赖契约.
- **Error codes / Colors**: 错误码必须引用 `packages/core/src/errors.ts` 的具名常量且 append-only;颜色收归 `packages/core/src/foundation/tokens`,业务组件只消费 Token 输出的 CSS 变量;禁止散落字符串字面量与局部硬编码颜色.

## Architecture

- **Entrypoints**: `packages/core/src/index.ts`(re-exports reactivity,controllers,tokens),`packages/vue/src/index.ts`(SFC 组件 + createChart + composables),`packages/vue/src/components/chart/KLineChart.vue`(legacy SFC).
- **Core engine**: `packages/core/src/engine/` —— chart,viewport,panes,renderers,interaction,markers,drawing.
- **Plugin subsystem**: `packages/core/src/foundation/plugin/` —— PluginHost,HookSystem,EventBus,ConfigManager,StateStore,RendererPluginManager(只负责 register/config,paint 走 Scene).
- **Rendering**: 管线 SSOT 是 `docs/rendering/rendering-pipeline.md`;分层更新由 `UpdateLevel` Main|Overlay|All 与正式 drawing 保留策略负责.已删除的 architecture/plugin 渲染文档不要复活.
- **StateKernel**: 图表业务状态的唯一事实来源,契约与目录见 `packages/core/src/engine/state/README.md`.硬约束:每段状态只有一个 writable signal;派生值只放 `computed()`;对外只暴露 `ReadonlySignal`;多字段写入用 `batch()` 合成一次通知;有相关语义的数据必须通过一次完整快照 Action 写入.
- **Agent Tools**: Agent 与用户等权,用户在 UI 能调用的入口就是 Agent 工具的入口.图表工具是 `packages/core/src/features/agent/tools/` 里的纯数据定义,运行时与宿主动作在 `packages/agent-runtime/src/{tools,search}/`,由宿主适配为 Pi 的 `RuntimeToolDefinition`.

## Known Quirks

- **Viewport too large**: 可能触发 `MAX_CANVAS_PIXELS`(`viewportState` 的 `clampDpr`),DPR 会被主动降级.
- **tsc 增量构建与产物**: 各包 `tsc -p tsconfig.build.json` 用 `incremental` + `node_modules/.tmp` 缓存,只比对源文件时间戳;若 `dist/` 被带外删除而缓存仍在,会跳过 emit 并退出 0(得到空 `dist`).删掉对应的 `tsconfig.build.*.tsbuildinfo` 再构建,CI 干净检出不受影响.

## 文档

- 编写、合并、归档和放置文档统一遵循 `docs/contributing/documentation.md`;按任务先查 `docs/design/README.md` 找到语义目录,不再只靠猜.
- `docs/design/` 根目录只允许 `README.md`;设计文档必须放入已有语义目录并登记到该目录 README,只有新语义领域才新建目录并同步根 README.禁止新增根目录散落 `.md`.
- 涉及核心 Core 引擎或持久化/迁移契约改动的文档放对应 `docs/design/<domain>/`,与实现同一个变更内更新;设计文档只写当前契约与边界,不写实施计划;不可逆决策放 `docs/adr/`,已被替代方案放 `docs/design/history/`.
- 已有设计文档、测试和实现矛盾时必须同步修正;重复或过期文档直接合并或删除,不保留第二份事实来源.
- 各包 README 由 `docs/fragments/`(可复用片段)和 `docs/templates/`(包级模板)经 `scripts/generate-readmes.mjs` 生成;只改 fragments,再 `pnpm docs:generate` 同步,`pnpm docs:check` 校验(含设计文档目录结构与链接检查 `scripts/check-design-docs.mjs`).

## Comment Style

- 每个文件必须有头部注释说明用途;每个函数必须有注释说明职责、参数和返回值,简单函数可从简.
- 关键代码必须有注释说明实现意图、业务规则或不直观的处理,一句话讲清是什么或为什么,不复述代码本身.
- 单行注释用 `//`;注释正文用中文,技术用语和专有词汇保留英文.

## SubAgent

- 除非用户明确要求,否则不要启动子代理;最多同时起三个.

## 杂项

- 请使用 Squash 合入 PR
- Github CLI: 不要用 `\` 转义.
- 包管理: 用 pnpm,不许用 npm.
