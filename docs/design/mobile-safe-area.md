# 移动端宿主安全区

## 目标

安全区只由一个宿主层负责。Android 外壳把系统栏、刘海与输入法从内容视口中排除，Web 业务 UI 始终只使用宿主交付的完整安全视口，不在组件内重复读取 `env(safe-area-inset-*)`。

## 所有权与数据流

- `MainActivity.applySafeAreaPadding()` 是 Android 安全区的唯一所有者：监听 `root` 的 `WindowInsetsCompat`，普通模式合并 `systemBars` 与 `displayCutout`，全屏模式只保留 `displayCutout`，底部再与 `ime` 取较大值，结果作为 `root` 的 padding。全屏时忽略系统栏也包含边缘滑动临时唤出的系统栏，避免布局跳动。
- `SafeAreaPolicy.resolveSafeAreaPadding()` 只包含 inset 合并规则与全屏模式判定，可脱离 Android 视图在 JVM 单测中验证。
- 应用 padding 后监听器通过 `WindowInsetsCompat.Builder.setInsets(types, Insets.NONE)` 把已处理的 `systemBars | displayCutout | ime` 清零后返回，而不是返回 `WindowInsetsCompat.CONSUMED`。这既告知 WebView 这些区域已由宿主处理（CSS 安全区保持为 0，不产生双倍留白），又保留后续 inset 变化的通知，避免旧 padding 滞留形成幽灵留白。
- 键盘避让由宿主 padding 完成：IME inset 增大时 `root` 收缩，WebView 的内容视口与输入控件一起缩进，不依赖页面局部处理；全屏时 IME 仍参与底部计算。
- Web 侧设置弹窗等组件只使用普通间距 Token；`settings-dialog.css` 不包含 `env(safe-area-inset-*)`。`compact` 全屏弹窗铺满的就是宿主交付的安全视口。
- 普通浏览器桌面/移动端由浏览器自身提供安全视口，同样不需要业务组件处理系统 inset。当前不实现 `viewport-fit=cover` 的独立 PWA 外壳；若未来增加该宿主形态，应在宿主层统一产出安全区 Token，业务组件仍不得直接读取环境变量。

## 不变量

- Android 外壳：`root` padding 是 WebView 安全视口的唯一来源，应用后必须清零对应 insets 再交给子树。
- Web 业务层：不得出现 `env(safe-area-inset-*)` 或按平台判断的局部安全区分支。
- 渲染进程重建、旋转、分屏和折叠屏变化都走同一个 `WindowInsetsCompat` 监听器，不维护第二份安全区状态。

## 验证

- `SafeAreaPolicyTest` 覆盖普通模式系统栏/刘海合并、全屏模式忽略系统栏但保留刘海、IME 底部取较大值。
- 真机 WebView 中普通模式下 `env(safe-area-inset-top/bottom/left/right)` 均为 `0px`，无幽灵 padding。
- 设置页头部紧贴状态栏下方，设置根屏、详情页与其他全屏浮层无额外顶部空白。
- 输入框聚焦弹出键盘时内容随宿主收缩，不被键盘遮挡；进入/退出全屏、边缘滑动唤出临时系统栏、旋转与渲染进程重建后仍保持正确。
