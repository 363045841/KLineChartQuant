// 生成文件：由 `pnpm tokens:build` 从 src/foundation/tokens/dtcg/scheme/{dark,light}.tokens.json 生成，请勿手改。
// 图表、工具栏与 Agent 共用的冷黑界面配色；控件轻填充，行情与指标承担主要色彩。
import type { UiColors } from './types.js'

export const darkInterfaceColors: UiColors = {
  background: '#151619',
  surface: '#1B1E24',
  surroundBackground: '#1B1E24', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
  tabActiveBackground: '#1B1E24', // 活动标签的填充：与标题栏同色，边界只由栏内 SVG 轮廓负责。
  noticeBackground: '#272C36', // 一般提示与说明区域的背景，不表示警告、错误或交互强调。
  inputBackground: '#272C36', // 输入区域的常驻背景，包含组合式数值输入框。
  card: '#20242C',
  input: '#1D2027',
  popover: '#232730', // 浮层菜单与弹层表面：比 input 抬高一级，避免在深色图表背景上失去层次。
  controlBackground: '#272C36',
  hover: '#2F3542',
  selected: '#2A303C', // 列表、菜单与导航的当前项底色；低强调常驻层，控件开关用 active。
  active: '#E6EAF2', // 开启态的反相强调底：左工具栏当前工具与价格轴 A/L 共用，配 onActive 约 14:1。
  onActive: '#151619', // active 底色上的文字与图标：取反相表面色，与底强对比。
  brandSurface: '#F5F5F7', // 深色主题的高反差雪花白实心底；与深色标题栏清晰分离（约 16.7:1），配碳黑主标，避免占用行情绿/红语义色。
  brandOn: '#0B0C0F', // 深色主题 brandSurface 上的碳黑主标，对 #F5F5F7 达 18.2:1 AAA。
  highlight: '#FFFFFF1F', // 轻强调底：叠加在深色表面上，不随预设 accent 变化。
  selection: '#FFFFFF2E', // 文本选区底，比 highlight 强一档。
  focusRing: '#FFFFFF8C', // box-shadow 聚焦环：55% 白，对深色底满足非文本 3:1。
  border: '#303643',
  borderStrong: '#626C80',
  text: '#ECEFF5',
  textSoft: '#8891A2',
  muted: '#B0B8C7',
  accent: '#626D82',
  accentStrong: '#556179',
  focus: '#94A3BC',
  warningBackground: '#302717',
  warningBorder: '#8F681D',
  warningText: '#E6B85C',
  warningStrong: '#B9822B',
  dangerBackground: '#351D1F',
  dangerBorder: '#A94F55',
  dangerText: '#FF8585',
  success: '#45C58E',
  warning: '#F0B44C',
  danger: '#FF7373',
  neutral: '#8891A2',
  onAccent: '#FFFFFF',
  secondaryButtonText: '#B4BDCC',
  switchOn: '#626D82', // 开关 on 态轨道：深色沿用交互灰蓝。
  switchOff: '#8891A2', // 开关 off 态轨道：比描边更亮一档，保证白色圆钮与轨道、轨道与背景的对比。
  switchThumb: '#FFFFFF', // 开关圆钮：两个主题统一使用白色。
}

export const lightInterfaceColors: UiColors = {
  background: '#FFFFFF',
  surface: '#F7F8FB',
  surroundBackground: '#F1F3F7', // 图表周围的工作区背景：标题栏、工具栏、侧边栏与面板外壳。
  tabActiveBackground: '#F1F3F7', // 活动标签的填充：与标题栏同色，边界只由栏内 SVG 轮廓负责。
  noticeBackground: '#F1F3F7', // 一般提示与说明区域的背景，不表示警告、错误或交互强调。
  inputBackground: '#F1F3F7', // 输入区域的常驻背景，包含组合式数值输入框。
  card: '#FFFFFF',
  input: '#FFFFFF',
  popover: '#FFFFFF',
  controlBackground: '#E8ECF2',
  hover: '#0F172A0D', // 冷石板黑 5.1%：叠在任意浅色表面上都清晰可辨且保持冷调技术质感。
  selected: '#E2E6EE', // 列表、菜单与导航的当前项底色；低强调常驻层，控件开关用 active。
  active: '#000000', // 开启态的反相强调底：左工具栏当前工具与价格轴 A/L 共用，配 onActive 21:1。
  onActive: '#FFFFFF', // active 底色上的文字与图标：取反相表面色，与底强对比。
  brandSurface: '#0B0C0F', // 品牌标记的碳黑实心底；不透明度 100%，配纯白主标（对比度 19.7:1 AAA），避免占用行情绿/红语义色。
  brandOn: '#FFFFFF', // 浅色主题 brandSurface 上的纯白主标，对 #0B0C0F 达 19.7:1 AAA。
  highlight: '#0000001A', // 轻强调底：说明框、标签胶囊、悬停强调。中性透明层，不跟随各预设的 accent。
  selection: '#0000002E', // 文本选区底（编辑器 selection），比 highlight 强一档，仍保持中性。
  focusRing: '#0F131A8C', // box-shadow 聚焦环：55% 冷墨黑，对白底满足非文本 3:1；组件不得再用 accent 百分比现算。
  border: '#0F172A17', // 冷石板黑 9.0%：克制的画布与轴线细描边，不制造多余框线感。
  borderStrong: '#64748B',
  text: '#11151C',
  textSoft: '#5D6677',
  muted: '#4B5363',
  accent: '#0F131A', // 浅色唯一的交互强调色取冷墨黑：交易界面里蓝色与涨跌色、状态色争夺注意力，改用冷灰阶深端做“墨”，白字 18.8:1。
  accentStrong: '#000000', // accent 的悬停/按下阶，压到纯黑。
  focus: '#0F131A', // 焦点环与 accent 同色，靠 outline-offset 与元素分离；焦点不靠半透明自造。
  warningBackground: '#FFF8E8',
  warningBorder: '#D29A3A',
  warningText: '#AD7414',
  warningStrong: '#996311',
  dangerBackground: '#FFF1F1',
  dangerBorder: '#D56A6A',
  dangerText: '#C63F3F',
  success: '#16885A',
  warning: '#C58A1A',
  danger: '#D14B4B',
  neutral: '#4B5363',
  onAccent: '#FFFFFF',
  secondaryButtonText: '#4B5363',
  switchOn: '#4B5363', // 开关 on 态轨道：浅色使用中性灰，避免大面积墨黑压过内容。
  switchOff: '#64748B', // 开关 off 态轨道：中性描边色，与白色圆钮保持非文本对比。
  switchThumb: '#FFFFFF', // 开关圆钮：两个主题统一使用白色。
}
