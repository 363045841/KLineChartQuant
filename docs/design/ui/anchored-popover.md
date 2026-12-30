# 锚定浮层生命周期与定位

`useAnchoredPopover` 是锚定浮层的公共组合入口，`BasePopover`、`useTooltip`、`useColorPicker` 以及受控的 `MenuSurface` / `AnchoredDialog`（经 `useAnchoredSurface`）共用同一套生命周期和定位能力。本文规定生命周期、定位策略与焦点行为，不规定具体业务浮层的内容。

## 生命周期

`usePopoverLifecycle` 统一管理开合、禁用状态、触发器/面板 ref 变化与作用域销毁：

- `open` 变化同步触发 `onClose`；`onOpen` 在 Vue 完成面板渲染后的 `nextTick` 触发，每次打开最多一次，过期代次或已关闭时丢弃。
- `show()` 要求面板存在、未禁用、未打开，并且具有触发器或坐标原点；`hide({ restoreFocus })` 根据面板是否包含当前焦点决定是否归还焦点，默认显式传值时以参数为准，归还目标优先 `restoreFocusTo`，否则触发器。
- 禁用变为 `true` 时立即隐藏且不归还焦点；触发器或面板 ref 改变导致已打开面板关闭；作用域销毁时置为已销毁并隐藏面板。
- 原生 Popover 驱动把 `popovertarget` 与 `popover` 绑定到触发器和面板，在 `beforetoggle` 拒绝禁用状态下的打开，在 `toggle` 打开后发出 `ready`；不支持 Popover API 时使用 document 级回退层栈，由脚本维护打开状态。
- 回退层栈按 document 共享：进入时通过“触发器是否位于已有面板内”确定父层，关闭与父层无继承关系的其它层；指针按下时关闭被点击层之上的全部层（点击所有层之外会关闭全部层）；Escape 关闭栈顶层并归还焦点；离开层时递归关闭其后代；最后一个层离开后移除 document 监听器。Teleport 到其它容器的子面板仍通过该栈保持父子关系。

## 定位策略

定位能力按实例创建时选择一次：原生 Popover 与 CSS anchor positioning 均可用、方向属于块轴（`auto` / `top` / `bottom`）、`align` 为 `start`、未强制 `positioning: 'floating'` 且未提供坐标 `origin` 时使用 CSS anchor positioning；其余情况统一使用 Floating UI。

- CSS anchor 定位把 `anchor-name` 放在触发器、`position-anchor` 与 `position-area` 放在面板；`auto` 允许 `flip-block` / `flip-inline` 回退，显式方向只允许行内翻转；`offset` 变成块方向 margin，`matchTriggerWidth` 使用 `anchor-size(width)`，`maxHeight` 约束可用高度。
- Floating UI 定位在需要时懒加载 `@floating-ui/dom`，使用 `fixed` 策略、偏移、视口翻转（仅 `auto`）、移位与尺寸约束；显式 `top` / `bottom` 不垂直翻转，`auto` 可翻转。坐标 `origin` 包装为零尺寸虚拟参考元素，不依赖真实触发器，缺少触发器的右键菜单因此复用同一生命周期。
- 关闭、改变 ref 或定位选项、销毁作用域都会中止上一轮定位会话（`AbortController`）；迟到的 backend import 不得挂载观察器，只有当前会话的最新测量结果可以写入面板样式。
- 首次测量完成前 Floating UI 面板保持透明度 0 且不接收指针事件，避免先落在兜底位置再跳变；坐标锚点在测量前先落在原点下方。

## 焦点与浏览器边界

原生场景的轻量关闭由浏览器焦点行为承担；程序化关闭（如 `BasePopover` 暴露的 `hide`）与回退栈 Escape 可以显式把焦点归还触发器。`BasePopover` 的 hover 模式不保留 `popovertarget`，使用指针/焦点进出与延迟收起，避免点击触发浏览器原生切换。原生 top layer 与 CSS anchor 布局属于浏览器行为，组件测试只覆盖可编排的生命周期、取消与测量顺序；相关实现位于 `packages/vue/src/composables/overlay/`。
