# 浅色界面：白底 + 冷墨描边 + 墨黑强调

浅色界面配色在 `packages/core/src/foundation/tokens/dtcg/scheme/light.tokens.json` 中维护，经 `pnpm tokens:build` 生成 `interface-colors.ts`、`theme-light.ts` 与 CSS 变量。交互强调不使用蓝色系：蓝色与涨跌红绿、警示橙、信息蓝争夺注意力；浅色交互强调使用灰阶深端的冷墨黑，靠表面层次与实心块表达交互。

## 表面与 Token 取值

- 表面用纯白 `#FFFFFF`，次级表面 `#F7F8FB`，chrome/提示/输入底 `#F1F3F7`，控件底 `#E8ECF2`；不靠大面积灰色块分层。
- 描边与 hover 使用冷石板黑透明层，叠在任何浅色表面上都成立；选中态是中性冷灰，文字/图标用墨黑，而不是彩色底块。
- 浅色预设覆盖其视觉色表时，强调色与中性层仍遵循同一规则（不使用蓝色系、不把中间灰压在透明层上）；正文色不随预设漂移。

| role | 值 | 说明 |
| --- | --- | --- |
| background / chartBackground | `#FFFFFF` | K 线画布用纯白 |
| surface | `#F7F8FB` | 内容面（浮层、编辑区、卡片底默认 surface 来源） |
| surroundBackground | `#F1F3F7` | chrome：标题栏、工具栏、侧边栏与面板外壳 |
| noticeBackground / inputBackground | `#F1F3F7` | 提示说明块与输入区常驻背景 |
| card / input / popover | `#FFFFFF` | 卡片、输入框、浮层 |
| controlBackground | `#E8ECF2` | 交互控件默认底 |
| hover | `#0F172A0D` | 冷石板黑 5.1%，叠在任意浅色表面上 |
| selected | `#E2E6EE` | 列表/菜单/导航当前项，低强调常驻层 |
| active / onActive | `#000000` / `#FFFFFF` | 开启态反相强调块：左工具栏当前工具、右侧价格轴 A/L |
| highlight | `#0000001A` | 轻强调底：说明框、标签胶囊、悬停强调；中性透明层 |
| selection | `#0000002E` | 文本选区底（编辑器），比 highlight 强一档 |
| focusRing | `#0F131A8C` | box-shadow 聚焦环，55% 冷墨黑，满足非文本 3:1 |
| border | `#0F172A17` | 冷石板黑 9%，克制细描边 |
| borderStrong | `#64748B` | 强调描边 |
| text | `#11151C` | 正文 |
| textSoft | `#5D6677` | 辅助文字 |
| muted | `#4B5363` | 次要文字/轴文本来源 |
| accent | `#0F131A` | 冷墨黑强调；未使用蓝色系 |
| accentStrong | `#000000` | accent 的悬停/按下阶 |
| focus | `#0F131A` | 与 accent 同色，靠 `outline-offset` 分离 |
| brandSurface / brandOn | `#0B0C0F` / `#FFFFFF` | 应用图标品牌标记：高反差黑白反相实心底 + 主标 |
| selectionStroke / selectionFill | `#0F131A` / `#0F131A33` | 图表选区与界面强调色同源（accent 20%） |
| gridMajor / gridMinor | `#E5E9F0` / `#EEF1F6` | 画布网格 |
| crosshairLine | `#64748B` | 十字线 |
| legendBackground | `#FFFFFFCC` | 图例遮罩 = 画布色 80% 不透明 |

## 约定

- 浅色交互强调用冷墨黑，不用蓝色系，也不使用中间灰压在半透明层上。
- 描边、悬停这类中性层用冷石板黑透明，不做「每个表面一种灰」。
- 状态色由语义 Token 提供（`ui.selected`、`ui.active`、`ui.onActive`、`ui.highlight`、`ui.selection`、`ui.focusRing`、`ui.hover`、`ui.controlBackground`、`ui.focus`），组件不得用 `color-mix(accent N%)` 自造选中态、聚焦态或说明框底色。
- 开启态是反相实心块：浅色黑底白字、深色 `#E6EAF2` 底深字；左工具栏与价格轴 A/L 共用 `ui.active` / `ui.onActive`。
- `ui.selected` 只表示列表、菜单与导航的当前项：低强调、不配前景色；控件开关一律用 `ui.active`。
- `highlight` / `selection` / `focusRing` 是中性透明层，所有预设继承同一组值，不随各预设 accent 改变。
- 深色主题、行情方向色和其余命名风格预设保留各自定义。
