# Vue Signal bridge

Core 拥有图表业务状态；Vue 通过 `packages/vue/src/utils/signalBridge.ts` 读取，不复制业务状态到 Vue 可写 ref，也不克隆 Core 集合。

## 契约

- `useSignalSource(source, project, fallback, filterChanges = false)` 返回只读 `ComputedRef`。内部用 `customRef` 把 Core 的 `peek()` 接到 Vue 的依赖追踪，把 `subscribe()` 接到 Vue 失效通知；不保存第二份业务快照。`customRef` 的 `set` 为空实现，Core 是唯一写入方。
- `source` 是 getter，可依赖控制器 `Ref`；`watch(source, ..., { immediate: true, flush: 'sync' })` 同步监听控制器或可选来源门控，切换来源时在连接新订阅前释放旧订阅（`onCleanup`）。缺失来源时读取 `computed(fallback)` 的惰性回退值。调用必须位于组件 setup 或 `effectScope` 中，由该作用域持有 watcher；作用域销毁时取消订阅。
- `coreSignalToVueRef(signal)` 把 Core `ReadonlySignal` 映射为无投影的 `ComputedRef`，保留对象引用身份。
- `useControllerSignal(controllerRef, select, fallback)` 返回完整选值投影；`useControllerSignalValue(controllerRef, select, project, fallback)` 以 `filterChanges = true` 仅保留上一次投影结果做 `Object.is` 比较，屏蔽高频无关变化（例如只滚动视口而缩放级别不变）对 Vue 消费者的无谓失效。
- Vue 自身的 `computed` 缓存投影结果是 Vue 的派生缓存，不是独立可写业务状态；共享设备环境、设置、图例、标尺与指标投影等由 Core 提供响应式来源，Vue 不手工枚举依赖或自建刷新信号。

## 消费范围

- 通过 bridge 读取：设备环境（`useDeviceEnvironment`）、图表设置/主题、序列与比较品种、指标实例与目录、绘图工具与选中集、Pane/轴布局、图例上下文、警报规则与脚本目录、范围预置与交互门控等业务投影。
- 保留 Vue 本地状态：命令反馈、未读数、编辑草稿、弹窗与菜单开关、局部交互偏好等不属于 Core 业务事实的 UI 状态。
- 直接订阅 Core 信号仅用于需要直接写 DOM 或发布事件的场景：默认 K 线 tooltip 内容与定位（直写 DOM 以避免 VNode patch）、`useInteractionBridge` 的交互快照投影、副窗格的控制器就绪/几何与外部发布，以及工作台外观/主题同步订阅；这些订阅仍不把 Core 业务值写回 Vue 可写状态。
