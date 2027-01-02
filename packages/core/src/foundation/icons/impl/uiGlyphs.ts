/**
 * 对标 Geist Icons 与 Lucide 标准相切圆弧几何的通用交互、导航、开发排版与市场状态图标集。
 *
 * 规格：
 * - 常规交互图标统一采用原生 `18×18` 网格（`1.35px` 光学主笔触，双层半透景深 + 烟熏玻璃微面）；
 * - 工具栏折叠微角标 `chevron-micro-right` 采用原生 `12×12` 网格（`1.25px` 笔触）；
 * - 专为 `LeftToolbar` / `SidePanelShell` 保留原生 `24×24` 对应版本；
 * - 所有复合运动部件（箭杆+箭头、桶盖+提手、镜框+手柄）统一以 `<g>` 编排联动，杜绝拆裂。
 */
import type { KlcIconCategory, KlcIconGrid, KlcIconSpec } from '../types.js'
import { c, g, l, p, r } from './builders.js'

const ui = (
  category: KlcIconCategory,
  id: string,
  label: string,
  nodes: KlcIconSpec['nodes'],
  grid: KlcIconGrid = 18,
): KlcIconSpec => ({
  id,
  label,
  category,
  grid,
  nodes,
})

/** 中性静态指示图标：只继承容器 currentColor，不参与按钮唤醒变色与微动效。 */
const neutral = (spec: KlcIconSpec): KlcIconSpec => ({ ...spec, presentation: 'neutral' })

export const KLC_UI_ICON_SPECS: readonly KlcIconSpec[] = [
  // ── 导航与窗格拓扑（26 枚） ──────────────────────────────────────────
  neutral(
    ui(
      'navigation',
      'chevron-micro-right',
      '展开子工具组',
      [p('M4.5 3L7.5 6L4.5 9', { join: 'round' })],
      12,
    ),
  ),
  neutral(
    ui('navigation', 'chevron-down', '向下展开', [p('M4.5 6.8L9 11.3L13.5 6.8', { join: 'round' })]),
  ),
  neutral(
    ui('navigation', 'chevron-up', '向上收起', [p('M4.5 11.2L9 6.7L13.5 11.2', { join: 'round' })]),
  ),
  neutral(
    ui('navigation', 'chevron-left', '上一项', [p('M11.2 4.5L6.7 9L11.2 13.5', { join: 'round' })]),
  ),
  neutral(
    ui('navigation', 'chevron-right', '下一项', [p('M6.8 4.5L11.3 9L6.8 13.5', { join: 'round' })]),
  ),
  ui('navigation', 'chevrons-right', '回到最新', [
    p('M4.4 4.5L8.9 9L4.4 13.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-r' }),
    p('M9.1 4.5L13.6 9L9.1 13.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-r' }),
  ]),
  ui('navigation', 'arrow-left', '向左移动', [
    g('arrow-l', [
      l(14.5, 9, 3.8, 9, { strokeTone: 'blue' }),
      p('M7.8 5L3.8 9L7.8 13', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrow-right', '向右前进', [
    g('arrow-r', [
      l(3.5, 9, 14.2, 9, { strokeTone: 'blue' }),
      p('M10.2 5L14.2 9L10.2 13', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrow-up', '上移一层', [
    g('arrow-u', [
      l(9, 14.5, 9, 3.8, { strokeTone: 'blue' }),
      p('M5 7.8L9 3.8L13 7.8', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrow-down', '下移一层', [
    g('arrow-d', [
      l(9, 3.5, 9, 14.2, { strokeTone: 'blue' }),
      p('M5 10.2L9 14.2L13 10.2', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrow-up-right', '斜向突破 / 跳转', [
    g('arrow-ur', [p('M4.8 13.2L13.2 4.8M7.5 4.8H13.2V10.5', { strokeTone: 'up', join: 'round' })]),
  ]),
  ui('navigation', 'arrow-down-right', '斜向回撤', [
    g('arrow-dr', [
      p('M4.8 4.8L13.2 13.2M13.2 7.5V13.2H7.5', { strokeTone: 'down', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrow-bar-up', '置于顶层', [
    l(3.8, 3.5, 14.2, 3.5, { strokeTone: 'gold', fx: 'tray' }),
    g('arrow-u', [
      l(9, 14.8, 9, 6.2, { strokeTone: 'blue' }),
      p('M5.6 9.4L9 6L12.4 9.4', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrow-bar-down', '置于底层', [
    l(3.8, 14.5, 14.2, 14.5, { strokeTone: 'gold', fx: 'tray' }),
    g('arrow-d', [
      l(9, 3.2, 9, 11.8, { strokeTone: 'blue' }),
      p('M5.6 8.6L9 12L12.4 8.6', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'arrows-horizontal', '水平双向跨度', [
    g('search-scan', [
      l(3.5, 9, 14.5, 9, { w: 1.2, op: 0.7, strokeTone: 'blue' }),
      p('M6.2 6.2L3.4 9L6.2 11.8M11.8 6.2L14.6 9L11.8 11.8', {
        strokeTone: 'cyan',
        join: 'round',
      }),
    ]),
  ]),
  ui('navigation', 'arrows-move', '自由拖拽移动', [
    g('search-scan', [
      p('M9 2.8V15.2M2.8 9H15.2', { w: 1.15, op: 0.65, strokeTone: 'blue' }),
      p(
        'M7.2 4.6L9 2.8L10.8 4.6M7.2 13.4L9 15.2L10.8 13.4M4.6 7.2L2.8 9L4.6 10.8M13.4 7.2L15.2 9L13.4 10.8',
        { strokeTone: 'cyan', join: 'round' },
      ),
    ]),
  ]),
  ui('navigation', 'external-link', '新窗口打开链接', [
    p(
      'M13.25 9.75V13.75A1.5 1.5 0 0 1 11.75 15.25H4.25A1.5 1.5 0 0 1 2.75 13.75V6.25A1.5 1.5 0 0 1 4.25 4.75H8.25',
      { op: 0.72, strokeTone: 'blue' },
    ),
    g('arrow-ur', [
      p('M11 2.75H15.25V7M7.75 10.25L15.25 2.75', { strokeTone: 'cyan', join: 'round' }),
    ]),
  ]),
  ui('navigation', 'maximize', '全屏最大化', [
    p(
      'M6.25 2.75H4.25A1.5 1.5 0 0 0 2.75 4.25V6.25M15.25 6.25V4.25A1.5 1.5 0 0 0 13.75 2.75H11.75M2.75 11.75V13.75A1.5 1.5 0 0 0 4.25 15.25H6.25M11.75 15.25H13.75A1.5 1.5 0 0 0 15.25 13.75V11.75',
      { strokeTone: 'cyan', join: 'round', fx: 'search-scan' },
    ),
  ]),
  ui('navigation', 'minimize', '退出全屏', [
    p(
      'M6.25 2.75V4.75A1.5 1.5 0 0 1 4.75 6.25H2.75M15.25 6.25H13.25A1.5 1.5 0 0 1 11.75 4.75V2.75M2.75 11.75H4.75A1.5 1.5 0 0 1 6.25 13.25V15.25M11.75 15.25V13.25A1.5 1.5 0 0 1 13.25 11.75H15.25',
      { strokeTone: 'cyan', join: 'round', fx: 'search-scan' },
    ),
  ]),
  ui('navigation', 'window-maximize', '独立浮动窗格', [
    r(2.5, 3.4, 13, 3.2, 1, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.4, 13, 11.2, 1.6, { strokeTone: 'blue' }),
    l(2.5, 6.6, 15.5, 6.6, { w: 1.2, op: 0.7, strokeTone: 'cyan' }),
  ]),
  ui('navigation', 'layout-sidebar', '切换侧边栏', [
    r(2.5, 3.4, 4.4, 11.2, 1, { w: 0, wash: true, fillTone: 'cyan' }),
    r(2.5, 3.4, 13, 11.2, 1.6, { strokeTone: 'blue' }),
    l(6.9, 3.4, 6.9, 14.6, { w: 1.2, op: 0.72, strokeTone: 'cyan' }),
  ]),
  ui('navigation', 'layout-sidebar-left-expand', '展开左侧栏', [
    r(2.5, 3.4, 4, 11.2, 1, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.4, 13, 11.2, 1.6, { strokeTone: 'blue' }),
    l(6.5, 3.4, 6.5, 14.6, { w: 1.15, op: 0.65, strokeTone: 'cyan' }),
    p('M9.8 7.2L11.8 9L9.8 10.8', { strokeTone: 'cyan', join: 'round', fx: 'arrow-r' }),
  ]),
  ui('navigation', 'layout-sidebar-right-expand', '展开右侧栏', [
    r(11.5, 3.4, 4, 11.2, 1, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.4, 13, 11.2, 1.6, { strokeTone: 'blue' }),
    l(11.5, 3.4, 11.5, 14.6, { w: 1.15, op: 0.65, strokeTone: 'cyan' }),
    p('M8.2 7.2L6.2 9L8.2 10.8', { strokeTone: 'cyan', join: 'round', fx: 'arrow-l' }),
  ]),
  ui(
    'navigation',
    'layout-sidebar-left-expand-24',
    '切换到左侧 (24px)',
    [
      r(3.8, 4.5, 5.2, 15, 1.5, { w: 0, wash: true, fillTone: 'blue' }),
      r(3.8, 4.5, 16.4, 15, 2.2, { strokeTone: 'blue' }),
      l(9, 4.5, 9, 19.5, { w: 1.35, op: 0.65, strokeTone: 'cyan' }),
      p('M13.2 9.5L16 12L13.2 14.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-r' }),
    ],
    24,
  ),
  ui(
    'navigation',
    'layout-sidebar-right-expand-24',
    '切换到右侧 (24px)',
    [
      r(15, 4.5, 5.2, 15, 1.5, { w: 0, wash: true, fillTone: 'blue' }),
      r(3.8, 4.5, 16.4, 15, 2.2, { strokeTone: 'blue' }),
      l(15, 4.5, 15, 19.5, { w: 1.35, op: 0.65, strokeTone: 'cyan' }),
      p('M10.8 9.5L8 12L10.8 14.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-l' }),
    ],
    24,
  ),
  ui('navigation', 'menu-2', '导航菜单', [
    p('M3 5H15', { strokeTone: 'blue', fx: 'draw', stagger: 0 }),
    p('M3 9H15', { strokeTone: 'blue', fx: 'draw', stagger: 1 }),
    p('M3 13H10.5', { op: 0.68, strokeTone: 'cyan', fx: 'draw', stagger: 2 }),
  ]),
  ui('navigation', 'dots', '更多操作', [
    c(4.5, 9, 1.15, { fillSolid: true, fillTone: 'cyan', stagger: 0 }),
    c(9, 9, 1.15, { fillSolid: true, fillTone: 'blue', stagger: 1 }),
    c(13.5, 9, 1.15, { fillSolid: true, fillTone: 'cyan', stagger: 2 }),
  ]),
  // ── 高频操作与通用控件（28 枚） ──────────────────────────────────────
  ui('actions', 'search', '全局搜索', [
    g('search-scan', [
      c(8, 8, 4.6, { wash: true, fillTone: 'cyan', strokeTone: 'blue' }),
      l(11.3, 11.3, 15, 15, { strokeTone: 'cyan' }),
    ]),
  ]),
  ui('actions', 'plus', '新建 / 添加', [
    p('M9 3.5V14.5M3.5 9H14.5', { strokeTone: 'cyan', fx: 'turn-90', ox: 9, oy: 9 }),
  ]),
  ui('actions', 'minus', '减少 / 折叠', [p('M3.8 9H14.2', { strokeTone: 'cyan', fx: 'draw' })]),
  ui('actions', 'minus-vertical', '分隔符', [l(9, 3.5, 9, 14.5, { op: 0.45 })]),
  ui('actions', 'x', '关闭', [
    p('M4.5 4.5L13.5 13.5M13.5 4.5L4.5 13.5', { strokeTone: 'cyan', fx: 'turn-90', ox: 9, oy: 9 }),
  ]),
  ui('actions', 'check', '已勾选确认', [
    p('M3.5 9.4L7.2 13L14.5 5.2', { strokeTone: 'up', join: 'round', fx: 'draw' }),
  ]),
  ui('actions', 'copy', '复制', [
    p(
      'M3.5 11.5A1.25 1.25 0 0 1 2.25 10.25V3.5A1.25 1.25 0 0 1 3.5 2.25H10.25A1.25 1.25 0 0 1 11.5 3.5',
      { op: 0.58, strokeTone: 'cyan', fx: 'sheet-back' },
    ),
    r(6.25, 6.25, 9.5, 9.5, 1.5, {
      wash: true,
      fillTone: 'blue',
      strokeTone: 'blue',
      fx: 'sheet-front',
    }),
  ]),
  ui('actions', 'copy-plus', '克隆副本', [
    p(
      'M3.5 11.5A1.25 1.25 0 0 1 2.25 10.25V3.5A1.25 1.25 0 0 1 3.5 2.25H10.25A1.25 1.25 0 0 1 11.5 3.5',
      { op: 0.58, strokeTone: 'cyan', fx: 'sheet-back' },
    ),
    g('sheet-front', [
      r(6.25, 6.25, 9.5, 9.5, 1.5, {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
      }),
      p('M11 9V13M9 11H13', {
        w: 1.2,
        strokeTone: 'up',
        fx: 'badge-pop',
        ox: 11,
        oy: 11,
      }),
    ]),
  ]),
  ui('actions', 'clipboard', '粘贴剪贴板', [
    p(
      'M11.5 3.75H13.25A1.25 1.25 0 0 1 14.5 5V14.25A1.25 1.25 0 0 1 13.25 15.5H4.75A1.25 1.25 0 0 1 3.5 14.25V5A1.25 1.25 0 0 1 4.75 3.75H6.5',
      { wash: true, fillTone: 'blue', strokeTone: 'blue' },
    ),
    r(6.5, 2.25, 5, 2.75, 0.8, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'shackle',
    }),
  ]),
  ui('actions', 'cut', '剪切', [
    g(
      'write',
      [
        c(4.92, 4.92, 2.04, {
          wash: true,
          fillTone: 'gold',
          strokeTone: 'gold',
        }),
        c(4.92, 13.08, 2.04, {
          wash: true,
          fillTone: 'gold',
          strokeTone: 'gold',
        }),
        p('M14.44 3.56L6.36 11.64', { strokeTone: 'cyan' }),
        p('M6.36 6.36L9 9M10.9 10.9L14.44 14.44', { op: 0.65, strokeTone: 'blue' }),
      ],
      { ox: 9, oy: 9 },
    ),
  ]),
  ui('actions', 'download', '导出下载', [
    g('arrow-d', [
      p('M9 2.75V11M5.75 7.75L9 11L12.25 7.75', { strokeTone: 'cyan', join: 'round' }),
    ]),
    p('M15.25 11.25V13.75A1.5 1.5 0 0 1 13.75 15.25H4.25A1.5 1.5 0 0 1 2.75 13.75V11.25', {
      strokeTone: 'blue',
      fx: 'tray',
    }),
  ]),
  ui('actions', 'device-floppy', '保存布局', [
    p(
      'M11.18 2.88a1.36 1.36 0 0 1 0.95 0.41l2.58 2.58a1.36 1.36 0 0 1 0.41 0.95V13.76a1.36 1.36 0 0 1 -1.36 1.36H4.24a1.36 1.36 0 0 1 -1.36 -1.36V4.24a1.36 1.36 0 0 1 1.36 -1.36Z',
      { wash: true, fillTone: 'blue', strokeTone: 'blue', join: 'round' },
    ),
    p('M5.6 2.88v2.72a0.68 0.68 0 0 0 0.68 0.68h4.76', {
      w: 1.2,
      op: 0.68,
      strokeTone: 'cyan',
      fx: 'shackle',
    }),
    p('M12.4 15.12v-4.76a0.68 0.68 0 0 0 -0.68 -0.68H6.28a0.68 0.68 0 0 0 -0.68 0.68v4.76', {
      w: 1.2,
      op: 0.75,
      strokeTone: 'cyan',
    }),
  ]),
  ui('actions', 'refresh', '刷新同步', [
    g(
      'spin-180',
      [
        p(
          'M2.88 9a6.12 6.12 0 0 1 6.12 -6.12a6.63 6.63 0 0 1 4.58 1.86L15.12 6.28M15.12 2.88v3.4h-3.4M15.12 9a6.12 6.12 0 0 1 -6.12 6.12a6.63 6.63 0 0 1 -4.58 -1.86L2.88 11.72M6.28 11.72H2.88v3.4',
          { strokeTone: 'cyan', join: 'round' },
        ),
      ],
      { ox: 9, oy: 9 },
    ),
  ]),
  ui('actions', 'settings', '图表与参数设置', [
    p(
      'M7.42 3.65a1.59 1.59 0 0 1 3.17 0a1.59 1.59 0 0 0 2.26 1.3a1.59 1.59 0 0 1 1.58 2.74a1.59 1.59 0 0 0 0 2.61a1.59 1.59 0 0 1 -1.58 2.74a1.59 1.59 0 0 0 -2.26 1.3a1.59 1.59 0 0 1 -3.17 0a1.59 1.59 0 0 0 -2.26 -1.3a1.59 1.59 0 0 1 -1.58 -2.74a1.59 1.59 0 0 0 0 -2.61A1.59 1.59 0 0 1 5.16 4.95a1.59 1.59 0 0 0 2.26 -1.3Z',
      { strokeTone: 'blue', fx: 'gear', ox: 9, oy: 9 },
    ),
    c(9, 9, 2.05, {
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
      fx: 'gear-core',
      ox: 9,
      oy: 9,
    }),
  ]),
  ui('actions', 'adjustments-horizontal', '高级筛选调节', [
    p('M2.8 5.5H7.6M11.4 5.5H15.2M2.8 12.5H6.4M10.2 12.5H15.2', {
      op: 0.65,
      strokeTone: 'blue',
    }),
    c(9.5, 5.5, 1.8, { wash: true, fillTone: 'cyan', strokeTone: 'cyan', fx: 'arrow-r' }),
    c(8.3, 12.5, 1.8, { wash: true, fillTone: 'gold', strokeTone: 'gold', fx: 'arrow-l' }),
  ]),
  ui('actions', 'tool', '调试与维护工具', [
    p(
      'M10.84 5.12a0.68 0.68 0 0 0 0 0.95l1.09 1.09a0.68 0.68 0 0 0 0.95 0l2.11 -2.11c0.22 -0.22 0.59 -0.15 0.67 0.15a4.08 4.08 0 0 1 -5.62 4.8l-5.38 5.38a0.68 0.68 0 0 1 -2.04 -2.04l5.38 -5.38a4.08 4.08 0 0 1 4.8 -5.62c0.3 0.08 0.37 0.45 0.15 0.67Z',
      {
        wash: true,
        fillTone: 'violet',
        strokeTone: 'violet',
        join: 'round',
        fx: 'write',
        ox: 9,
        oy: 9,
      },
    ),
  ]),
  ui('actions', 'link', '分组联动', [
    p('M6.96 12.4H5.6A3.4 3.4 0 0 1 5.6 5.6h1.36M11.04 5.6h1.36a3.4 3.4 0 1 1 0 6.8h-1.36', {
      strokeTone: 'blue',
      fx: 'search-scan',
    }),
    p('M6.28 9h5.44', { strokeTone: 'gold', fx: 'draw' }),
  ]),
  ui('actions', 'star', '加入收藏', [
    p(
      'M8.68 2.4a0.36 0.36 0 0 1 0.65 0l1.57 3.18a1.44 1.44 0 0 0 1.08 0.79l3.51 0.51a0.36 0.36 0 0 1 0.2 0.61l-2.54 2.47a1.44 1.44 0 0 0 -0.42 1.28l0.6 3.5a0.36 0.36 0 0 1 -0.52 0.38l-3.14 -1.65a1.44 1.44 0 0 0 -1.34 0L5.19 15.13a0.36 0.36 0 0 1 -0.52 -0.38l0.6 -3.49a1.44 1.44 0 0 0 -0.42 -1.28L2.31 7.5a0.36 0.36 0 0 1 0.2 -0.62l3.51 -0.51a1.44 1.44 0 0 0 1.09 -0.79Z',
      {
        strokeTone: 'gold',
        join: 'round',
        fx: 'twinkle',
        ox: 9,
        oy: 9.2,
      },
    ),
  ]),
  ui('actions', 'star-filled', '已收藏', [
    p(
      'M8.68 2.4a0.36 0.36 0 0 1 0.65 0l1.57 3.18a1.44 1.44 0 0 0 1.08 0.79l3.51 0.51a0.36 0.36 0 0 1 0.2 0.61l-2.54 2.47a1.44 1.44 0 0 0 -0.42 1.28l0.6 3.5a0.36 0.36 0 0 1 -0.52 0.38l-3.14 -1.65a1.44 1.44 0 0 0 -1.34 0L5.19 15.13a0.36 0.36 0 0 1 -0.52 -0.38l0.6 -3.49a1.44 1.44 0 0 0 -0.42 -1.28L2.31 7.5a0.36 0.36 0 0 1 0.2 -0.62l3.51 -0.51a1.44 1.44 0 0 0 1.09 -0.79Z',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'twinkle',
        ox: 9,
        oy: 9.2,
      },
    ),
  ]),
  ui('actions', 'bookmark', '模板与收藏', [
    p(
      'M5.2 2.4h7.6a1.8 1.8 0 0 1 1.8 1.8v11.55a0.9 0.9 0 0 1 -1.35 0.78l-3.55 -2.02a1.8 1.8 0 0 0 -1.8 0l-3.55 2.02A0.9 0.9 0 0 1 3.4 15.75V4.2a1.8 1.8 0 0 1 1.8 -1.8Z',
      {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
        fx: 'sheet-front',
      },
    ),
  ]),
  ui('actions', 'eye', '可见', [
    p(
      'M2.24 9.24a0.68 0.68 0 0 1 0 -0.47a7.31 7.31 0 0 1 13.52 0a0.68 0.68 0 0 1 0 0.47a7.31 7.31 0 0 1 -13.52 0Z',
      {
        strokeTone: 'blue',
        join: 'round',
        fx: 'eye-shell',
        ox: 9,
        oy: 9,
      },
    ),
    c(9, 9, 2.05, {
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
      fx: 'eye-pupil',
      ox: 9,
      oy: 9,
    }),
  ]),
  ui('actions', 'eye-off', '已隐藏', [
    p(
      'M8.14 4.29a7.31 7.31 0 0 1 7.62 4.47a0.68 0.68 0 0 1 0 0.47a7.31 7.31 0 0 1 -0.98 1.69M12.73 12.74a7.31 7.31 0 0 1 -10.48 -3.5a0.68 0.68 0 0 1 0 -0.47a7.31 7.31 0 0 1 3.02 -3.5',
      { op: 0.68, join: 'round' },
    ),
    p('M10.42 10.47a2.04 2.04 0 0 1 -2.88 -2.88', { w: 1.2, op: 0.55 }),
    p('M2.2 2.2L15.8 15.8', { strokeTone: 'down', fx: 'draw' }),
  ]),
  ui('actions', 'trash', '删除', [
    g(
      'lid',
      [
        p('M3 5H15M6.5 5V3.5A1.25 1.25 0 0 1 7.75 2.25H10.25A1.25 1.25 0 0 1 11.5 3.5V5', {
          strokeTone: 'danger',
          join: 'round',
        }),
      ],
      {
        ox: 9,
        oy: 5,
      },
    ),
    g(
      'bin',
      [
        p('M13.5 5V14A1.5 1.5 0 0 1 12 15.5H6A1.5 1.5 0 0 1 4.5 14V5', {
          wash: true,
          fillTone: 'danger',
          strokeTone: 'danger',
          join: 'round',
        }),
        p('M7.5 8V12.5M10.5 8V12.5', { w: 1.15, op: 0.58, strokeTone: 'danger' }),
      ],
      { ox: 9, oy: 15.5 },
    ),
  ]),
  ui('actions', 'list-details', '明细列表视图', [
    r(2.8, 3.8, 3, 3, 0.7, { wash: true, fillTone: 'cyan', strokeTone: 'cyan' }),
    r(2.8, 11.2, 3, 3, 0.7, { wash: true, fillTone: 'gold', strokeTone: 'gold' }),
    p('M7.8 5.3H15.2M7.8 12.7H15.2M2.8 9H15.2', { strokeTone: 'blue', fx: 'draw' }),
  ]),
  ui('actions', 'target', '定位锚点目标', [
    c(9, 9, 6.2, { strokeTone: 'blue', fx: 'search-scan' }),
    c(9, 9, 3.3, { w: 1.15, op: 0.62, strokeTone: 'cyan' }),
    c(9, 9, 1.2, { fillSolid: true, fillTone: 'gold' }),
  ]),
  ui('actions', 'crosshair', '十字准星', [
    c(9, 9, 5.6, { wash: true, fillTone: 'blue', strokeTone: 'blue', fx: 'search-scan' }),
    p('M9 2.2V5.2M9 12.8V15.8M2.2 9H5.2M12.8 9H15.8', { strokeTone: 'cyan' }),
  ]),
  ui('actions', 'chart-line', '折线序列图', [
    p('M2.8 3.5V14.5H15.2', { w: 1.2, op: 0.55 }),
    p('M4.8 12L8.2 8.4L10.8 10.5L14.8 5.2', {
      strokeTone: 'blue',
      join: 'round',
      fx: 'draw',
    }),
  ]),
  ui('actions', 'chart-arrows-vertical', '自适应纵轴缩放', [
    g('search-scan', [
      p('M5.5 3.5V14.5M3.5 5.5L5.5 3.5L7.5 5.5M3.5 12.5L5.5 14.5L7.5 12.5', {
        strokeTone: 'cyan',
        join: 'round',
      }),
    ]),
    p('M9.8 12.6L12.2 8.4L15 5.4', { strokeTone: 'up', join: 'round', fx: 'draw' }),
  ]),
  // ── 设置导航（5 枚） ──────────────────────────────────────────────────
  ui('actions', 'data-source', '数据源连接', [
    g('search-scan', [
      // 纯矩形机柜结构：对称占格与水平分层，避免非对称曲线造成视觉重心偏移。
      r(3.2, 3.8, 11.6, 10.4, 1.2, {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
      }),
      l(3.2, 7.2, 14.8, 7.2, { op: 0.52, strokeTone: 'cyan' }),
      l(3.2, 10.8, 14.8, 10.8, { op: 0.52, strokeTone: 'cyan' }),
    ]),
  ]),
  ui('actions', 'cache', '行情缓存', [
    r(3.2, 3.8, 11.6, 4.2, 1.3, { op: 0.52, strokeTone: 'cyan' }),
    r(3.2, 10, 11.6, 4.2, 1.3, {
      wash: true,
      fillTone: 'blue',
      strokeTone: 'blue',
    }),
  ]),
  ui('actions', 'theme', '主题预设', [
    g(
      'twinkle',
      [
        c(9, 9, 5.9, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
        p('M9 3.1a5.9 5.9 0 0 1 0 11.8Z', { fillSolid: true, fillTone: 'blue' }),
      ],
      { ox: 9, oy: 9 },
    ),
  ]),
  ui('actions', 'palette', '配色', [
    p(
      'M9 2.9C5.4 2.9 2.6 5.7 2.6 9.2c0 3.4 2.7 5.9 6 5.9.95 0 1.7-.65 1.7-1.5 0-.45-.2-.8-.2-1.2 0-.65.55-1.15 1.2-1.15h1.35c1.85 0 3.05-1.35 3.05-3.15C15.7 5.4 12.65 2.9 9 2.9Z',
      {
        wash: true,
        fillTone: 'violet',
        strokeTone: 'violet',
        join: 'round',
      },
    ),
    c(11.4, 11.75, 1.15, { op: 0.52, strokeTone: 'gold' }),
    c(6.4, 7.3, 0.95, { fillSolid: true, fillTone: 'violet' }),
    c(9.1, 5.9, 0.95, { fillSolid: true, fillTone: 'gold', stagger: 1 }),
    c(11.7, 7.1, 0.95, { fillSolid: true, fillTone: 'violet', stagger: 2 }),
  ]),
  ui('actions', 'gauge', '性能', [
    p('M2.8 12.1A6.2 6.2 0 0 1 15.2 12.1', {
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
    }),
    p('M9 7.2V8.6M5.1 8.1L6.1 9.1M12.9 8.1L11.9 9.1', {
      op: 0.52,
      strokeTone: 'gold',
    }),
    g('arc-cw', [l(9, 11.7, 12, 7.7, { strokeTone: 'gold' })], { ox: 9, oy: 12.1 }),
    c(9, 12.1, 1.3, { fillSolid: true, fillTone: 'cyan' }),
  ]),
  // ── 脚本编辑器、排版与回放传输（23 枚） ──────────────────────────────
  ui('dev', 'code', 'Pine / 量化脚本源码', [
    p('M6 5.5L2.8 9L6 12.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-l' }),
    p('M12 5.5L15.2 9L12 12.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-r' }),
    p('M10.2 4.2L7.8 13.8', { w: 1.2, op: 0.68, strokeTone: 'violet', fx: 'draw' }),
  ]),
  ui(
    'dev',
    'code-24',
    '代码编辑器 (左栏 24px)',
    [
      p('M8 7.5L3.8 12L8 16.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-l' }),
      p('M16 7.5L20.2 12L16 16.5', { strokeTone: 'cyan', join: 'round', fx: 'arrow-r' }),
      p('M13.6 5.5L10.4 18.5', { w: 1.35, op: 0.68, strokeTone: 'violet', fx: 'draw' }),
    ],
    24,
  ),
  ui('dev', 'file-code', '脚本文件', [
    p(
      'M11.04 2.2H4.92a1.36 1.36 0 0 0 -1.36 1.36v10.88a1.36 1.36 0 0 0 1.36 1.36h8.16a1.36 1.36 0 0 0 1.36 -1.36V5.6Z',
      { wash: true, fillTone: 'blue', strokeTone: 'blue', join: 'round' },
    ),
    p('M10.36 2.2v2.72a1.36 1.36 0 0 0 1.36 1.36h2.72', { w: 1.2, op: 0.65, strokeTone: 'cyan' }),
    p('M7.64 9.34L6.28 11.04l1.36 1.7M10.36 9.34l1.36 1.7l-1.36 1.7', {
      w: 1.15,
      strokeTone: 'violet',
      join: 'round',
      fx: 'search-scan',
    }),
  ]),
  ui('dev', 'folder', '脚本目录', [
    p(
      'M14.44 14.44a1.36 1.36 0 0 0 1.36 -1.36V6.28a1.36 1.36 0 0 0 -1.36 -1.36h-5.37a1.36 1.36 0 0 1 -1.15 -0.61L7.37 3.49A1.36 1.36 0 0 0 6.23 2.88H3.56a1.36 1.36 0 0 0 -1.36 1.36v8.84a1.36 1.36 0 0 0 1.36 1.36Z',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'arrow-u',
      },
    ),
  ]),
  ui('dev', 'folder-open', '已展开目录', [
    p(
      'M3.56 14.44a1.36 1.36 0 0 1 -1.36 -1.36V4.24a1.36 1.36 0 0 1 1.36 -1.36h2.65a1.36 1.36 0 0 1 1.15 0.61l0.55 0.82a1.36 1.36 0 0 0 1.14 0.61H13.08a1.36 1.36 0 0 1 1.36 1.36v1.36',
      { op: 0.68, strokeTone: 'gold' },
    ),
    p(
      'M3.56 14.44l1.43 -4.9A1.36 1.36 0 0 1 6.29 8.59H14.44a1.02 1.02 0 0 1 0.98 1.31l-1.14 3.59A1.36 1.36 0 0 1 12.98 14.44Z',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'sheet-front',
      },
    ),
  ]),
  ui('dev', 'terminal', '控制台终端', [
    r(2.5, 3.4, 13, 11.2, 1.8, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M5.2 6.8L7.6 9L5.2 11.2', { strokeTone: 'up', join: 'round', fx: 'arrow-r' }),
    p('M9.2 11.2H12.6', { strokeTone: 'cyan', fx: 'draw' }),
  ]),
  ui('dev', 'command', '全局命令面板 (⌘K)', [
    p(
      'M11.04 4.92v8.16a2.04 2.04 0 1 0 2.04 -2.04H4.92a2.04 2.04 0 1 0 2.04 2.04V4.92a2.04 2.04 0 1 0 -2.04 2.04h8.16a2.04 2.04 0 1 0 -2.04 -2.04Z',
      { strokeTone: 'violet', fx: 'turn-90', ox: 9, oy: 9 },
    ),
  ]),
  ui(
    'dev',
    'command-24',
    '全局命令面板 (左栏 24px)',
    [
      p(
        'M14.55 6.9v10.2a2.55 2.55 0 1 0 2.55 -2.55H6.9a2.55 2.55 0 1 0 2.55 2.55V6.9a2.55 2.55 0 1 0 -2.55 2.55h10.2a2.55 2.55 0 1 0 -2.55 -2.55Z',
        { strokeTone: 'violet', fx: 'turn-90', ox: 12, oy: 12 },
      ),
    ],
    24,
  ),
  ui('dev', 'keyboard', '快捷键指南', [
    r(2.2, 4.2, 13.6, 9.6, 1.6, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M4.6 7H5.4M7.4 7H8.2M10 7H10.8M12.6 7H13.4M4.6 9.4H5.4M7.4 9.4H8.2M10 9.4H13.4', {
      w: 1.25,
      op: 0.68,
      strokeTone: 'cyan',
    }),
    p('M6 11.6H12', { strokeTone: 'cyan', fx: 'tray' }),
  ]),
  ui('dev', 'brain', '量化推理模型', [
    g('search-scan', [
      p(
        'M12.81 5.26A2.04 2.04 0 1 0 9 4.24a2.04 2.04 0 1 0 -3.81 1.02M13.08 4.33a2.72 2.72 0 0 1 1.72 3.92M13.08 13.08a2.72 2.72 0 0 0 1.36 -5.08M14.42 12.73A2.72 2.72 0 1 1 9 13.08a2.72 2.72 0 1 1 -5.42 -0.35M4.92 13.08a2.72 2.72 0 0 1 -1.36 -5.08M4.92 4.33a2.72 2.72 0 0 0 -1.72 3.92',
        { wash: true, fillTone: 'violet', strokeTone: 'violet' },
      ),
      p('M9 13.08V4.24M11.04 9.68a2.84 2.84 0 0 1 -2.04 -2.72a2.84 2.84 0 0 1 -2.04 2.72', {
        w: 1.15,
        op: 0.65,
        strokeTone: 'cyan',
      }),
    ]),
  ]),
  ui('dev', 'align-left', '左对齐', [
    p('M3 4.5H15M3 10.5H15', { strokeTone: 'blue', fx: 'draw' }),
    p('M3 7.5H10.8M3 13.5H9.5', { op: 0.65, strokeTone: 'cyan', fx: 'draw', stagger: 1 }),
  ]),
  ui('dev', 'align-center', '居中对齐', [
    p('M3 4.5H15M3 10.5H15', { strokeTone: 'blue', fx: 'draw' }),
    p('M5.5 7.5H12.5M6 13.5H12', { op: 0.65, strokeTone: 'cyan', fx: 'draw', stagger: 1 }),
  ]),
  ui('dev', 'align-right', '右对齐', [
    p('M3 4.5H15M3 10.5H15', { strokeTone: 'blue', fx: 'draw' }),
    p('M7.2 7.5H15M8.5 13.5H15', { op: 0.65, strokeTone: 'cyan', fx: 'draw', stagger: 1 }),
  ]),
  ui('dev', 'align-justified', '两端对齐', [
    p('M3 4.5H15M3 10.5H15', { strokeTone: 'blue', fx: 'draw' }),
    p('M3 7.5H15M3 13.5H15', { op: 0.65, strokeTone: 'cyan', fx: 'draw', stagger: 1 }),
  ]),
  ui('dev', 'player-play', '开始播放 / 运行回测', [
    p(
      'M4.24 4.24a1.36 1.36 0 0 1 2.05 -1.18l8.16 4.76a1.36 1.36 0 0 1 0 2.35l-8.16 4.76A1.36 1.36 0 0 1 4.24 13.76Z',
      {
        wash: true,
        fillTone: 'up',
        strokeTone: 'up',
        join: 'round',
        fx: 'arrow-r',
      },
    ),
  ]),
  ui('dev', 'player-pause', '暂停回放', [
    r(4.5, 3.8, 3.2, 10.4, 0.9, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'bull',
    }),
    r(10.3, 3.8, 3.2, 10.4, 0.9, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'bear',
    }),
  ]),
  ui('dev', 'player-stop-filled', '终止运行', [
    r(4.2, 4.2, 9.6, 9.6, 1.8, {
      wash: true,
      fillTone: 'danger',
      strokeTone: 'danger',
      fx: 'badge-pop',
      ox: 9,
      oy: 9,
    }),
  ]),
  ui('dev', 'player-skip-forward', '单步推进一根 K 线', [
    p(
      'M4.94 3.75A1.36 1.36 0 0 0 2.88 4.92v8.16a1.36 1.36 0 0 0 2.06 1.17l6.8 -4.08a1.36 1.36 0 0 0 0 -2.33Z',
      {
        wash: true,
        fillTone: 'cyan',
        strokeTone: 'cyan',
        join: 'round',
        fx: 'arrow-r',
      },
    ),
    p('M15.12 3.56v10.88', { strokeTone: 'blue' }),
  ]),
  ui('dev', 'player-track-next', '快进跳至实时最新', [
    p(
      'M2.2 4.92a1.36 1.36 0 0 1 2.32 -0.96l4.08 4.08a1.36 1.36 0 0 1 0 1.92l-4.08 4.08A1.36 1.36 0 0 1 2.2 13.08Z',
      { op: 0.62, strokeTone: 'cyan', join: 'round' },
    ),
    p(
      'M9 4.92a1.36 1.36 0 0 1 2.32 -0.96l4.08 4.08a1.36 1.36 0 0 1 0 1.92l-4.08 4.08A1.36 1.36 0 0 1 9 13.08Z',
      {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
        fx: 'arrow-r',
      },
    ),
  ]),
  ui('dev', 'step-back', '后退一步', [
    p('M2.88 14.44V3.56', { strokeTone: 'blue' }),
    p(
      'M13.06 3.75A1.36 1.36 0 0 1 15.12 4.92v8.16a1.36 1.36 0 0 1 -2.06 1.17l-6.8 -4.08a1.36 1.36 0 0 1 0 -2.33Z',
      {
        wash: true,
        fillTone: 'cyan',
        strokeTone: 'cyan',
        join: 'round',
        fx: 'arrow-l',
      },
    ),
  ]),
  ui('dev', 'brand-github', 'GitHub 开源仓库', [
    g('arrow-u', [
      p(
        'M11.04 15.8v-2.72a3.26 3.26 0 0 0 -0.68 -2.38c2.04 0 4.08 -1.36 4.08 -3.74c0.05 -0.85 -0.18 -1.69 -0.68 -2.38c0.19 -0.78 0.19 -1.6 0 -2.38c0 0 -0.68 0 -2.04 1.02c-1.8 -0.34 -3.64 -0.34 -5.44 0C4.92 2.2 4.24 2.2 4.24 2.2c-0.2 0.78 -0.2 1.6 0 2.38A3.67 3.67 0 0 0 3.56 6.96c0 2.38 2.04 3.74 4.08 3.74c-0.27 0.33 -0.46 0.71 -0.58 1.12c-0.12 0.41 -0.15 0.84 -0.1 1.26v2.72',
        { wash: true, fillTone: 'violet', strokeTone: 'violet', join: 'round' },
      ),
      p('M6.96 13.08c-3.07 1.36 -3.4 -1.36 -4.76 -1.36', {
        op: 0.72,
        strokeTone: 'violet',
        join: 'round',
      }),
    ]),
  ]),
  ui(
    'dev',
    'brand-github-24',
    'GitHub 开源仓库 (左栏 24px)',
    [
      g('arrow-u', [
        p(
          'M14.55 20.5v-3.4a4.08 4.08 0 0 0 -0.85 -2.98c2.55 0 5.1 -1.7 5.1 -4.67c0.07 -1.06 -0.23 -2.11 -0.85 -2.98c0.24 -0.98 0.24 -2 0 -2.98c0 0 -0.85 0 -2.55 1.27c-2.24 -0.42 -4.56 -0.42 -6.8 0C6.9 3.5 6.05 3.5 6.05 3.5c-0.26 0.98 -0.26 2 0 2.98A4.59 4.59 0 0 0 5.2 9.45c0 2.98 2.55 4.67 5.1 4.67c-0.33 0.42 -0.58 0.89 -0.72 1.4c-0.14 0.51 -0.19 1.05 -0.13 1.57v3.4',
          {
            wash: true,
            fillTone: 'violet',
            strokeTone: 'violet',
            join: 'round',
          },
        ),
        p('M9.45 17.1c-3.83 1.7 -4.25 -1.7 -5.95 -1.7', {
          op: 0.72,
          strokeTone: 'violet',
          join: 'round',
        }),
      ]),
    ],
    24,
  ),
  // ── 市场状态、情绪因子与外观主题（16 枚） ────────────────────────────
  ui('status', 'info-circle', '说明信息', [
    c(9, 9, 6.4, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M9 8.2V12.4', { strokeTone: 'cyan', fx: 'draw' }),
    c(9, 5.8, 0.8, { fillSolid: true, fillTone: 'cyan' }),
  ]),
  ui('status', 'help-circle', '帮助文档', [
    c(9, 9, 6.4, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M7.1 6.9A1.9 1.9 0 1 1 9.8 8.6C9.2 9 9 9.4 9 10.2', {
      strokeTone: 'cyan',
      fx: 'draw',
    }),
    c(9, 12.6, 0.8, { fillSolid: true, fillTone: 'gold' }),
  ]),
  ui('status', 'help', '问题解答', [
    c(9, 9, 6.4, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M7.1 6.9A1.9 1.9 0 1 1 9.8 8.6C9.2 9 9 9.4 9 10.2', {
      strokeTone: 'cyan',
      fx: 'draw',
    }),
    c(9, 12.6, 0.8, { fillSolid: true, fillTone: 'gold' }),
  ]),
  ui('status', 'alert-triangle', '风险与异常警告', [
    g(
      'bell-dome',
      [
        p(
          'M15.62 13.08l-5.44 -9.52a1.36 1.36 0 0 0 -2.37 0l-5.44 9.52A1.36 1.36 0 0 0 3.56 15.12h10.88a1.36 1.36 0 0 0 1.18 -2.04Z',
          {
            wash: true,
            fillTone: 'gold',
            strokeTone: 'gold',
            join: 'round',
          },
        ),
        l(9, 7.6, 9, 10.6, { strokeTone: 'danger' }),
        c(9, 12.8, 0.75, { fillSolid: true, fillTone: 'danger' }),
      ],
      { ox: 9, oy: 4 },
    ),
  ]),
  ui('status', 'alert-circle', '错误提示', [
    c(9, 9, 6.4, { wash: true, fillTone: 'danger', strokeTone: 'danger', fx: 'search-scan' }),
    l(9, 5.8, 9, 9.8, { strokeTone: 'danger' }),
    c(9, 12.3, 0.8, { fillSolid: true, fillTone: 'danger' }),
  ]),
  ui('status', 'shield', '风控保护', [
    p(
      'M14.44 9.68c0 3.4 -2.38 5.1 -5.21 6.09a0.68 0.68 0 0 1 -0.46 -0.01C5.94 14.78 3.56 13.08 3.56 9.68V4.92a0.68 0.68 0 0 1 0.68 -0.68c1.36 0 3.06 -0.82 4.24 -1.85a0.8 0.8 0 0 1 1.03 0C10.71 3.43 12.4 4.24 13.76 4.24a0.68 0.68 0 0 1 0.68 0.68Z',
      {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
        fx: 'search-scan',
      },
    ),
  ]),
  ui('status', 'shield-check', '安全沙箱已就绪', [
    p(
      'M14.44 9.68c0 3.4 -2.38 5.1 -5.21 6.09a0.68 0.68 0 0 1 -0.46 -0.01C5.94 14.78 3.56 13.08 3.56 9.68V4.92a0.68 0.68 0 0 1 0.68 -0.68c1.36 0 3.06 -0.82 4.24 -1.85a0.8 0.8 0 0 1 1.03 0C10.71 3.43 12.4 4.24 13.76 4.24a0.68 0.68 0 0 1 0.68 0.68Z',
      {
        wash: true,
        fillTone: 'up',
        strokeTone: 'up',
        join: 'round',
      },
    ),
    p('M6.96 9l1.36 1.36l2.72 -2.72', { strokeTone: 'up', join: 'round', fx: 'draw' }),
  ]),
  ui('status', 'clock', '交易时段与周期', [
    c(9, 9, 6.4, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M9 5.2V9L11.8 10.6', {
      strokeTone: 'gold',
      join: 'round',
      fx: 'sweep',
      ox: 9,
      oy: 9,
    }),
  ]),
  ui('status', 'loader-2', '异步加载中', [
    p('M15.2 9A6.2 6.2 0 1 1 10.9 3.1', {
      strokeTone: 'cyan',
      fx: 'spin',
      ox: 9,
      oy: 9,
    }),
  ]),
  ui('status', 'trending-up', '多头动量上攻', [
    p('M2.2 12.4l4.42 -4.42l3.4 3.4L15.8 5.6', { strokeTone: 'up', join: 'round', fx: 'draw' }),
    p('M11.72 5.6h4.08v4.08', { strokeTone: 'up', join: 'round', fx: 'draw', stagger: 1 }),
  ]),
  ui('status', 'trending-down', '空头回撤下行', [
    p('M2.2 5.6l4.42 4.42l3.4 -3.4L15.8 12.4', { strokeTone: 'down', join: 'round', fx: 'draw' }),
    p('M11.72 12.4h4.08v-4.08', { strokeTone: 'down', join: 'round', fx: 'draw', stagger: 1 }),
  ]),
  ui('status', 'flame', '高热度活跃龙头', [
    p(
      'M9 2.88q0.68 2.72 2.72 4.42t2.04 3.74a0.68 0.68 0 0 1 -9.52 0a3.4 3.4 0 0 1 0.68 -2.04a0.68 0.68 0 0 0 3.4 0c0 -1.36 -1.02 -2.04 -1.02 -3.4q0 -1.36 1.7 -2.72Z',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'twinkle',
        ox: 9,
        oy: 12,
      },
    ),
  ]),
  ui('status', 'bolt', '极速异动触发', [
    p(
      'M3.56 10.36a0.68 0.68 0 0 1 -0.53 -1.11l6.73 -6.94a0.34 0.34 0 0 1 0.58 0.31l-1.31 4.09A0.68 0.68 0 0 0 9.68 7.64h4.76a0.68 0.68 0 0 1 0.53 1.11l-6.73 6.94a0.34 0.34 0 0 1 -0.58 -0.31l1.31 -4.09A0.68 0.68 0 0 0 8.32 10.36Z',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'twinkle',
        ox: 9,
        oy: 9,
      },
    ),
  ]),
  ui('status', 'sun', '浅色日间盘面', [
    c(9, 9, 2.8, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'gear-core',
      ox: 9,
      oy: 9,
    }),
    p(
      'M9 2.2v1.36M9 14.44v1.36M4.19 4.19l0.96 0.96M12.85 12.85l0.96 0.96M2.2 9h1.36M14.44 9h1.36M5.15 12.85l-0.96 0.96M13.81 4.19l-0.96 0.96',
      { strokeTone: 'gold', fx: 'turn-90', ox: 9, oy: 9 },
    ),
  ]),
  ui('status', 'moon', '黑曜石夜间盘面', [
    p(
      'M15.11 9.33a6.12 6.12 0 1 1 -6.44 -6.44c0.28 -0.01 0.42 0.31 0.27 0.55a4.08 4.08 0 0 0 5.62 5.62c0.23 -0.15 0.56 0 0.55 0.27Z',
      {
        wash: true,
        fillTone: 'violet',
        strokeTone: 'violet',
        join: 'round',
        fx: 'twinkle',
        ox: 9,
        oy: 9,
      },
    ),
  ]),
  ui('status', 'device-desktop', '跟随系统主题', [
    r(2.4, 3.2, 13.2, 9.2, 1.5, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
    p('M6.2 15H11.8M9 12.4V15', { op: 0.72, strokeTone: 'cyan', fx: 'tray' }),
  ]),
  // ── 分叉仓快捷绘图预设别名（4 枚） ──────────────────────────────────
  ui(
    'drawing',
    'angle',
    '角度与趋势测量',
    [
      p('M4.5 18.5L18.5 5.5M4.5 18.5H19.5', { strokeTone: 'blue', join: 'round', fx: 'draw' }),
      p('M12.5 18.5A8 8 0 0 0 10.2 12.8', { strokeTone: 'gold', fx: 'draw', stagger: 1 }),
    ],
    24,
  ),
  ui(
    'drawing',
    'equal',
    '平行通道快捷预设',
    [
      r(4.5, 9, 15, 6, 0.8, { w: 0, wash: true, fillTone: 'blue' }),
      p('M4.5 9H19.5', { strokeTone: 'blue', fx: 'draw' }),
      p('M4.5 15H19.5', { strokeTone: 'cyan', fx: 'draw', stagger: 1 }),
    ],
    24,
  ),
  ui(
    'drawing',
    'chart-dots-3',
    '谐波与波浪节点',
    [
      p('M4.5 17.5L9.5 6.5L14.5 14.5L19.5 5.5', {
        strokeTone: 'indigo',
        join: 'round',
        fx: 'draw',
      }),
      c(9.5, 6.5, 1.5, { fillSolid: true, fillTone: 'gold' }),
      c(14.5, 14.5, 1.5, { fillSolid: true, fillTone: 'cyan' }),
      c(19.5, 5.5, 1.5, { fillSolid: true, fillTone: 'gold' }),
    ],
    24,
  ),
  ui(
    'drawing',
    'shape',
    '几何标注图形',
    [
      r(4.5, 4.5, 9.2, 9.2, 1.5, {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        fx: 'sheet-back',
      }),
      c(15, 15, 4.8, {
        wash: true,
        fillTone: 'violet',
        strokeTone: 'violet',
        fx: 'sheet-front',
      }),
    ],
    24,
  ),
]
