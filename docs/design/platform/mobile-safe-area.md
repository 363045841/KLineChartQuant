# 移动端宿主安全区

安全区只由一个宿主层负责。Android 外壳把系统栏、刘海与输入法从内容视口中排除，Web 业务 UI 始终使用宿主交付的完整安全视口，不在组件内读取 `env(safe-area-inset-*)`。

## 所有权与数据流

- `MainActivity.applySafeAreaPadding()` 是 Android 安全区唯一所有者：为 `root` 注册 `WindowInsetsCompat` 监听，读取 `systemBars`、`displayCutout` 与 `ime`，把合并结果写入 `root` 的 padding。
- `SafeAreaPolicy.resolveSafeAreaPadding(systemBars, displayCutout, imeBottom, fullscreen)` 只负责合并规则，可脱离 Android 视图在 JVM 单测中验证：
  - 普通模式：左右上下分别取 `systemBars` 与 `displayCutout` 的较大值；
  - 全屏模式：只保留 `displayCutout`，忽略系统栏（包括边缘滑动临时唤出的系统栏），避免布局跳动；
  - 底部再与 `imeBottom` 取较大值，全屏时输入法仍参与计算。
- 监听器返回 `WindowInsetsCompat.Builder.setInsets(systemBars | displayCutout | ime, Insets.NONE).build()`，不使用 `CONSUMED`：像素已由宿主处理，WebView 收到的对应 CSS 安全区环境变量为零，同时保留后续 inset 变化通知，不因旧 padding 滞留产生幽灵留白。
- 键盘避让由宿主 padding 完成：IME inset 增大时 `root` 收缩，WebView 内容视口与输入控件一起缩进，不依赖页面局部处理。
- Web 侧弹窗、设置页等组件只使用普通间距 Token，`settings-dialog` 等样式不读取 `env(safe-area-inset-*)`；`compact` 全屏弹窗铺满的就是宿主交付的安全视口。普通浏览器桌面/移动端由浏览器自身提供安全视口，业务组件不做平台分支。

## 不变量

- Android 外壳：`root` padding 是 WebView 安全视口的唯一来源，应用后必须清零对应 insets 再交给子树。
- Web 业务层不得出现 `env(safe-area-inset-*)` 或按平台判断的局部安全区分支。
- 渲染进程重建、旋转、分屏与折叠屏变化都走同一个 `WindowInsetsCompat` 监听器，不维护第二份安全区状态。
- 当前不实现 `viewport-fit=cover` 的独立 PWA 外壳；若增加该宿主形态，安全区 Token 仍必须由宿主层统一产出，业务组件不得直接读取环境变量。

## 验证

- `SafeAreaPolicyTest` 覆盖普通模式系统栏/刘海合并、全屏忽略系统栏但保留刘海、底部与 IME 取较大值。
- Web 侧不出现 `env(safe-area-inset-*)` 或 `viewport-fit` 相关依赖，宿主层 padding 清零路径由 `MainActivity` 单一监听器承担。
