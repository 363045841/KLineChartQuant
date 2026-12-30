# 设备环境的单一事实来源

设备环境由 Core `foundation/device` 管理；每个浏览器窗口共享一份只读快照，包含 `deviceType`、`isCoarsePointer` 与 `resolved`。Vue 通过既有 signal bridge 读取，不复制检测逻辑或业务状态；配置模块公开统一读取入口 `getDeviceEnvironment` 与同步 `getDeviceType`，后者从同一快照读取。

## 检测与结算

- **设备类型**优先取 Client Hints 的异步 `formFactors`（`navigator.userAgentData.getHighEntropyValues(['formFactors'])`），在窗口环境首次创建时发起一次且不阻塞首帧；查询被拒绝、抛错、缺少 `formFactors` 或浏览器不支持时，都以同步估计结算，避免消费者永久等待。
- **`resolved`** 表示 `formFactors` 是否已结算：`false` 时 `deviceType` 是临时同步估计，`true` 时是权威值。没有 Client Hints 查询能力的窗口从 `resolved: true` 开始。
- `formFactors` 映射：同时包含 `Desktop` 与 `Tablet` 的可拆卸设备保持 `desktop`；`Tablet` 归为 `tablet`；`Mobile`/`Watch` 归为 `mobile`；未知或空保持同步估计。
- 同步估计按顺序：Client Hints `mobile === true` → `mobile`；UA 命中 iPad/Tablet/Android（非 mobile）→ `tablet`；UA 命中 iPhone/iPod/Android mobile/WebOS/BlackBerry/IEMobile/Opera Mini/mobile → `mobile`；`Macintosh` 且 `maxTouchPoints > 1` 的 iPadOS 桌面 UA → `tablet`；`maxTouchPoints > 1` 且粗指针且非 Windows 的 Android 平板桌面 UA → `tablet`；其余 `desktop`。
- **`isCoarsePointer`** 来自 `matchMedia('(pointer: coarse)')`，仅用于交互策略，不决定设备类型。
- 首个订阅者订阅时挂载指针能力 `change` 与窗口 `resize` 监听，最后一个退订者移除；快照只在三个字段变化时发布。无订阅者时读取也会刷新当前值。SSR 返回固定桌面快照，不初始化或缓存浏览器环境。

## 消费边界

- `KLineChart`、`WorkbenchContent` 与 `WorkspaceTabBar` 等按 `deviceType !== 'desktop'` 切换移动外壳；内置 tooltip 与外部插槽共用 `isCoarsePointer` 控制精细指针悬停显隐，并在能力变化时刷新。
- 脚本编辑器只在 `resolved === true` 且 `deviceType === 'desktop'` 时加载语言服务模块并启动语言 Worker；手机/平板保留 CodeMirror 基本编辑与 TypeScript 语法高亮，不提供 Worker 驱动的诊断、补全、悬停、参数提示与格式化。语言服务经独立 Compartment 启停，环境变化不重建编辑器文档；格式化入口仅在语言服务就绪、语言可用且文档可编辑时启用。独立编辑器窗口同样只在桌面且已结算时提供。
- Client Hints 查询属于窗口环境创建流程，不放在编辑器组件内部；图表场景在页面打开时即发起并结算。设备环境变化只影响策略派生，不直接改变业务状态的所有权。
