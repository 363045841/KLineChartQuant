/**
 * K 线形态、筹码轮廓、多图拓扑、右侧边舱与绘图工具栏控制图标集。
 *
 * 规格：
 * - `chart` 域（顶栏 K 线形态、筹码轮廓、多图网格、回放与指标）：原生 `18×18`（`1.35px` 主笔触）；
 * - `rail` 域（右侧边舱入口）：原生 `24×24`（`1.5px` 主笔触）；
 * - `toolbar` 域（磁吸、连续绘图、锁定、显隐、橡皮、清空、撤销/重做）：左栏 `24×24` / 顶栏 `18×18`。
 */
import type { KlcIconSpec } from '../types.js'
import { c, g, l, p, poly, r } from './builders.js'
const chart18 = (id: string, label: string, nodes: KlcIconSpec['nodes']): KlcIconSpec => ({
  id,
  label,
  category: 'chart',
  grid: 18,
  nodes,
})
const rail24 = (id: string, label: string, nodes: KlcIconSpec['nodes']): KlcIconSpec => ({
  id,
  label,
  category: 'rail',
  grid: 24,
  nodes,
})
const toolbar24 = (id: string, label: string, nodes: KlcIconSpec['nodes']): KlcIconSpec => ({
  id,
  label,
  category: 'toolbar',
  grid: 24,
  nodes,
})
const toolbar18 = (id: string, label: string, nodes: KlcIconSpec['nodes']): KlcIconSpec => ({
  id,
  label,
  category: 'toolbar',
  grid: 18,
  nodes,
})
export const KLC_CHART_AND_RAIL_ICON_SPECS: readonly KlcIconSpec[] = [
  // ── K 线形态与筹码轮廓（14 × 18×18） ───────────────────────────────
  chart18('candlestick', '实心 K 线', [
    g('bull', [
      p('M5.5 2V4.5M5.5 12.5V16', { w: 1.2, strokeTone: 'up' }),
      r(3.5, 4.5, 4, 8, 0.8, { wash: true, fillTone: 'up', strokeTone: 'up' }),
    ]),
    g('bear', [
      p('M12.5 2.5V6M12.5 12.5V15.5', { w: 1.2, op: 0.72, strokeTone: 'down' }),
      r(10.5, 6, 4, 6.5, 0.8, { wash: true, fillTone: 'down', strokeTone: 'down' }),
    ]),
  ]),
  chart18('hollow-candlestick', '空心 K 线', [
    g('bull', [
      p('M5.5 2V4.5M5.5 12.5V16', { w: 1.2, strokeTone: 'up' }),
      r(3.5, 4.5, 4, 8, 0.8, { strokeTone: 'up' }),
    ]),
    g('bear', [
      p('M12.5 2.5V6M12.5 12.5V15.5', { w: 1.2, op: 0.72, strokeTone: 'down' }),
      r(10.5, 6, 4, 6.5, 0.8, { wash: true, fillTone: 'down', strokeTone: 'down' }),
    ]),
  ]),
  chart18('heikin-ashi', '平均 K 线 (Heikin-Ashi)', [
    g('bull', [
      p('M5.5 3V6.5M5.5 13.5V15.5', { w: 1.2, strokeTone: 'up' }),
      r(3.5, 6.5, 4, 7, 0.8, { wash: true, fillTone: 'up', strokeTone: 'up' }),
    ]),
    g(
      'bull',
      [
        p('M12.5 2V4M12.5 11V13.5', { w: 1.2, strokeTone: 'up' }),
        r(10.5, 4, 4, 7, 0.8, { wash: true, fillTone: 'up', strokeTone: 'up' }),
      ],
      { stagger: 1 },
    ),
    l(7.5, 10, 10.5, 10, { w: 1.1, dash: '1.5 1.5', op: 0.55, strokeTone: 'gold' }),
  ]),
  chart18('renko', '砖形图 (Renko)', [
    r(2.5, 11.2, 4.2, 4.2, 0.7, { op: 0.72, strokeTone: 'up' }),
    r(6.7, 7, 4.2, 4.2, 0.7, { wash: true, fillTone: 'up', strokeTone: 'up' }),
    r(10.9, 2.8, 4.2, 4.2, 0.7, { wash: true, fillTone: 'up', strokeTone: 'up', fx: 'bull' }),
  ]),
  chart18('line-break', '新价线 (Line Break)', [
    r(2.5, 9.2, 3.4, 5.5, 0.6, { op: 0.72, strokeTone: 'up' }),
    r(7.3, 4.2, 3.4, 5.5, 0.6, { wash: true, fillTone: 'up', strokeTone: 'up', fx: 'bull' }),
    r(12.1, 6.5, 3.4, 6.8, 0.6, {
      wash: true,
      fillTone: 'down',
      strokeTone: 'down',
      fx: 'bear',
    }),
  ]),
  chart18('ohlc-bar', '美国线 (OHLC)', [
    g('bull', [p('M5.5 2.5V15.5M3 11.5H5.5M5.5 5.5H8', { strokeTone: 'up' })]),
    g('bear', [p('M12.5 3.5V14.5M10 6.5H12.5M12.5 11.5H15', { strokeTone: 'down' })]),
  ]),
  chart18('high-low', '高-低线', [
    g('bull', [p('M4.5 4.5V14M3.3 4.5H5.7', { op: 0.72, strokeTone: 'cyan' })]),
    p('M9 2.5V15.5M7.8 2.5H10.2', { strokeTone: 'blue' }),
    g('bear', [p('M13.5 5.5V13.5M12.3 5.5H14.7', { op: 0.72, strokeTone: 'cyan' })]),
  ]),
  chart18('line', '线形图', [
    p('M2.2 13.5L6.4 8.4L10.2 11.2L15.6 4.6', {
      strokeTone: 'blue',
      join: 'round',
      fx: 'draw',
    }),
    c(15.6, 4.6, 1.35, { fillSolid: true, fillTone: 'cyan' }),
  ]),
  chart18('area', '面积图', [
    poly('2.2,13 6.4,8.2 10.2,10.8 15.8,4.5 15.8,15.2 2.2,15.2', {
      w: 0,
      wash: true,
      fillTone: 'blue',
    }),
    p('M2.2 13L6.4 8.2L10.2 10.8L15.8 4.5', {
      strokeTone: 'blue',
      join: 'round',
      fx: 'draw',
    }),
    l(2.2, 15.2, 15.8, 15.2, { w: 1.05, op: 0.42, strokeTone: 'cyan' }),
  ]),
  chart18('footprint', '订单流足迹图', [
    l(9, 2.2, 9, 15.8, { w: 1.25 }),
    r(3.5, 3.4, 4.2, 2.6, 0.5, { w: 1.1, op: 0.68, strokeTone: 'down', fx: 'bar-r', ox: 7.7 }),
    r(10.3, 3.4, 5.2, 2.6, 0.5, {
      w: 1.1,
      wash: true,
      fillTone: 'up',
      strokeTone: 'up',
      fx: 'bar-l',
      ox: 10.3,
    }),
    r(2.4, 7.7, 5.3, 2.6, 0.5, {
      w: 1.15,
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'bar-r',
      ox: 7.7,
      stagger: 1,
    }),
    r(10.3, 7.7, 4.4, 2.6, 0.5, {
      w: 1.1,
      wash: true,
      fillTone: 'up',
      strokeTone: 'up',
      fx: 'bar-l',
      ox: 10.3,
      stagger: 1,
    }),
    r(4.5, 12, 3.2, 2.6, 0.5, {
      w: 1.1,
      op: 0.62,
      strokeTone: 'down',
      fx: 'bar-r',
      ox: 7.7,
      stagger: 2,
    }),
    r(10.3, 12, 3.4, 2.6, 0.5, {
      w: 1.1,
      op: 0.62,
      strokeTone: 'up',
      fx: 'bar-l',
      ox: 10.3,
      stagger: 2,
    }),
  ]),
  chart18('profile-vrvp', '可视区筹码分布 (VRVP)', [
    l(15.5, 2.2, 15.5, 15.8),
    r(9, 3.4, 6.5, 2.4, 0.5, {
      w: 1.15,
      op: 0.62,
      strokeTone: 'cyan',
      fx: 'bar-r',
      ox: 15.5,
      stagger: 0,
    }),
    r(2.5, 7.5, 13, 3, 0.6, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'bar-r',
      ox: 15.5,
      stagger: 1,
    }),
    r(6.2, 12.2, 9.3, 2.4, 0.5, {
      w: 1.15,
      op: 0.62,
      strokeTone: 'cyan',
      fx: 'bar-r',
      ox: 15.5,
      stagger: 2,
    }),
  ]),
  chart18('profile-svp', '分段筹码分布 (SVP)', [
    l(2.5, 2.2, 2.5, 15.8),
    l(15.5, 2.2, 15.5, 15.8, { w: 1.05, dash: '2 2', op: 0.45, strokeTone: 'cyan' }),
    r(2.5, 3.4, 6.5, 2.4, 0.5, {
      w: 1.15,
      op: 0.62,
      strokeTone: 'cyan',
      fx: 'bar-l',
      ox: 2.5,
      stagger: 0,
    }),
    r(2.5, 7.5, 10.8, 3, 0.6, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'bar-l',
      ox: 2.5,
      stagger: 1,
    }),
    r(2.5, 12.2, 8, 2.4, 0.5, {
      w: 1.15,
      op: 0.62,
      strokeTone: 'cyan',
      fx: 'bar-l',
      ox: 2.5,
      stagger: 2,
    }),
  ]),
  chart18('profile-tpo', '市场轮廓 (TPO)', [
    l(2.5, 2.2, 2.5, 15.8),
    r(4.2, 3.4, 2.6, 2.6, 0.5, { w: 1.15, op: 0.72, strokeTone: 'cyan' }),
    r(8, 3.4, 2.6, 2.6, 0.5, { w: 1.15, op: 0.5, strokeTone: 'cyan' }),
    r(4.2, 7.7, 2.6, 2.6, 0.5, { wash: true, fillTone: 'gold', strokeTone: 'gold' }),
    r(8, 7.7, 2.6, 2.6, 0.5, { wash: true, fillTone: 'gold', strokeTone: 'gold' }),
    r(11.8, 7.7, 2.6, 2.6, 0.5, {
      wash: true,
      fillTone: 'gold',
      strokeTone: 'gold',
      fx: 'badge-pop',
      ox: 13.1,
      oy: 9,
    }),
    r(4.2, 12, 2.6, 2.6, 0.5, { w: 1.15, op: 0.72, strokeTone: 'cyan' }),
  ]),
  chart18('profile-off', '关闭筹码轮廓', [
    c(9, 9, 6.2, { op: 0.65, strokeTone: 'blue' }),
    p('M4.6 13.4L13.4 4.6', { strokeTone: 'down', fx: 'draw' }),
  ]),
  // ── 多图布局拓扑与顶栏金融控件（14 枚） ─────────────────────────────
  chart18('layout-grid', '四宫格多图布局', [
    r(2.5, 2.5, 5.5, 5.5, 1.2, {
      wash: true,
      fillTone: 'blue',
      strokeTone: 'blue',
      fx: 'sheet-back',
    }),
    r(10, 2.5, 5.5, 5.5, 1.2, { op: 0.75, strokeTone: 'cyan' }),
    r(2.5, 10, 5.5, 5.5, 1.2, { op: 0.75, strokeTone: 'cyan' }),
    r(10, 10, 5.5, 5.5, 1.2, { strokeTone: 'blue', fx: 'sheet-front' }),
  ]),
  chart18('grid-1', '单图全屏布局', [
    r(2.5, 3.2, 13, 11.6, 1.8, {
      wash: true,
      fillTone: 'blue',
      strokeTone: 'blue',
      fx: 'search-scan',
    }),
  ]),
  chart18('grid-2h', '左右双图布局', [
    r(2.5, 3.2, 6.5, 11.6, 1, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.2, 13, 11.6, 1.8, { strokeTone: 'blue' }),
    p('M9 3.2V14.8', { strokeTone: 'cyan', fx: 'draw' }),
  ]),
  chart18('grid-2v', '上下双图布局', [
    r(2.5, 3.2, 13, 5.8, 1, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.2, 13, 11.6, 1.8, { strokeTone: 'blue' }),
    p('M2.5 9H15.5', { strokeTone: 'cyan', fx: 'draw' }),
  ]),
  chart18('grid-3', '三图主副布局', [
    r(2.5, 3.2, 6.8, 11.6, 1, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.2, 13, 11.6, 1.8, { strokeTone: 'blue' }),
    p('M9.3 3.2V14.8M9.3 9H15.5', { strokeTone: 'cyan', fx: 'draw' }),
  ]),
  chart18('grid-6', '六宫格盯盘布局', [
    r(2.5, 3.2, 4.33, 5.8, 0.8, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.2, 13, 11.6, 1.8, { strokeTone: 'blue' }),
    p('M6.83 3.2V14.8M11.17 3.2V14.8M2.5 9H15.5', { w: 1.15, op: 0.72, strokeTone: 'cyan' }),
  ]),
  chart18('grid-8', '八宫格矩阵布局', [
    r(2.5, 3.2, 3.25, 5.8, 0.8, { w: 0, wash: true, fillTone: 'blue' }),
    r(2.5, 3.2, 13, 11.6, 1.8, { strokeTone: 'blue' }),
    p('M5.75 3.2V14.8M9 3.2V14.8M12.25 3.2V14.8M2.5 9H15.5', {
      w: 1.05,
      op: 0.68,
      strokeTone: 'cyan',
    }),
  ]),
  chart18('template', '工作区模板', [
    r(2.5, 2.8, 13, 4.2, 1, { w: 0, wash: true, fillTone: 'indigo' }),
    r(2.5, 2.8, 13, 12.4, 1.8, { strokeTone: 'blue' }),
    p('M2.5 7H15.5M7.5 7V15.2', { w: 1.2, op: 0.72, strokeTone: 'cyan', fx: 'draw' }),
  ]),
  chart18('math-function', '技术指标 (fx)', [
    p('M4.5 14.5A2 2 0 0 0 6.45 13L7.85 5A2 2 0 0 1 9.8 3.5H10.6', {
      strokeTone: 'violet',
      fx: 'draw',
    }),
    l(5.2, 8.2, 9.6, 8.2, { strokeTone: 'violet' }),
    g('badge-pop', [p('M11.2 10L14.8 14M14.8 10L11.2 14', { w: 1.25, strokeTone: 'gold' })], {
      ox: 13,
      oy: 12,
    }),
  ]),
  {
    id: 'math-function-24',
    label: '技术指标 (左栏 24px)',
    category: 'toolbar',
    grid: 24,
    nodes: [
      p('M5.8 19.2A2.6 2.6 0 0 0 8.35 17.2L10.25 6.8A2.6 2.6 0 0 1 12.8 4.8H13.8', {
        strokeTone: 'violet',
        fx: 'draw',
      }),
      l(6.8, 11, 12.6, 11, { strokeTone: 'violet' }),
      g('badge-pop', [p('M14.8 13.5L19.5 18.8M19.5 13.5L14.8 18.8', { strokeTone: 'gold' })], {
        ox: 17.15,
        oy: 16.15,
      }),
    ],
  },
  chart18('replay', '历史 K 线回放', [
    l(3.2, 4, 3.2, 14, { strokeTone: 'cyan' }),
    g('arrow-l', [
      p(
        'M11.2 4.8A.8.8 0 0 1 12.45 5.46V12.54A.8.8 0 0 1 11.2 13.2L6.1 9.66A.8.8 0 0 1 6.1 8.34Z',
        { wash: true, fillTone: 'cyan', strokeTone: 'cyan', join: 'round' },
      ),
      p('M15.4 5.4V12.6L12.5 10.5', {
        w: 1.2,
        op: 0.58,
        strokeTone: 'blue',
        join: 'round',
      }),
    ]),
  ]),
  chart18('camera', '图表快照截图', [
    p(
      'M10.36 3.56a1.36 1.36 0 0 1 1.2 0.71l0.33 0.61A1.36 1.36 0 0 0 13.08 5.6H14.44a1.36 1.36 0 0 1 1.36 1.36v6.12a1.36 1.36 0 0 1 -1.36 1.36H3.56a1.36 1.36 0 0 1 -1.36 -1.36V6.96a1.36 1.36 0 0 1 1.36 -1.36h1.36a1.36 1.36 0 0 0 1.2 -0.71l0.33 -0.61A1.36 1.36 0 0 1 7.64 3.56Z',
      { strokeTone: 'blue' },
    ),
    c(9, 9.68, 2.15, {
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
      fx: 'eye-pupil',
      ox: 9,
      oy: 9.68,
    }),
  ]),
  chart18('calendar-search', '跳转至指定日期', [
    p(
      'M15.12 8.66V4.92a1.36 1.36 0 0 0 -1.36 -1.36H4.24a1.36 1.36 0 0 0 -1.36 1.36v9.52a1.36 1.36 0 0 0 1.36 1.36h4.62',
      { strokeTone: 'blue' },
    ),
    p('M6.28 2.2v2.72M11.72 2.2v2.72M2.88 7.64h12.24', { w: 1.2, op: 0.68, strokeTone: 'cyan' }),
    g('search-scan', [
      c(12.81, 12.81, 2.05, {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
      }),
      p('M14.3 14.3L15.8 15.8', { strokeTone: 'gold' }),
    ]),
  ]),
  // ── 右侧边舱入口（12 × 24×24） ───────────────────────────────────────
  rail24('sparkles', 'AI 投研星盘', [
    p(
      'M11.17 4.28a0.84 0.84 0 0 1 1.65 0l0.88 4.67a1.68 1.68 0 0 0 1.34 1.34l4.67 0.88a0.84 0.84 0 0 1 0 1.65l-4.67 0.88a1.68 1.68 0 0 0 -1.34 1.34l-0.88 4.67a0.84 0.84 0 0 1 -1.65 0l-0.88 -4.67a1.68 1.68 0 0 0 -1.34 -1.34l-4.67 -0.88a0.84 0.84 0 0 1 0 -1.65l4.67 -0.88a1.68 1.68 0 0 0 1.34 -1.34Z',
      {
        wash: true,
        fillTone: 'violet',
        strokeTone: 'violet',
        join: 'round',
        fx: 'twinkle',
        ox: 12,
        oy: 12,
      },
    ),
    g('badge-pop', [p('M18.72 4.02v3.36M20.4 5.7h-3.36', { w: 1.35, strokeTone: 'gold' })], {
      ox: 18.72,
      oy: 5.7,
      stagger: 1,
    }),
    c(5.45, 18.55, 1.35, {
      fillSolid: true,
      fillTone: 'gold',
      stagger: 2,
    }),
  ]),
  rail24('bell', '价格与条件预警', [
    p(
      'M4.49 14.86A0.86 0.86 0 0 0 5.12 16.3h13.76a0.86 0.86 0 0 0 0.64 -1.44C18.37 13.68 17.16 12.43 17.16 8.56A5.16 5.16 0 0 0 6.84 8.56c0 3.87 -1.21 5.12 -2.35 6.3Z',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'bell-dome',
        ox: 12,
        oy: 4.5,
      },
    ),
    p('M10.51 19.74a1.72 1.72 0 0 0 2.98 0', {
      strokeTone: 'gold',
      fx: 'bell-clapper',
      ox: 12,
      oy: 17,
    }),
  ]),
  rail24('bell-plus', '新建预警', [
    p(
      'M18.88 14.12a7.74 7.74 0 0 0 0.63 0.74A0.86 0.86 0 0 1 18.88 16.3H5.12a0.86 0.86 0 0 1 -0.64 -1.44C5.63 13.68 6.84 12.43 6.84 8.56a5.16 5.16 0 0 1 7.52 -4.59',
      {
        wash: true,
        fillTone: 'gold',
        strokeTone: 'gold',
        join: 'round',
        fx: 'bell-dome',
        ox: 12,
        oy: 4.5,
      },
    ),
    p('M10.51 19.74a1.72 1.72 0 0 0 2.98 0', {
      strokeTone: 'gold',
      fx: 'bell-clapper',
      ox: 12,
      oy: 17,
    }),
    g('badge-pop', [p('M15.27 7.87h4.82M17.68 5.46v4.82', { strokeTone: 'up' })], {
      ox: 17.68,
      oy: 7.87,
      stagger: 1,
    }),
  ]),
  rail24('bookmark-24', '自选观察列表', [
    g('arrow-u', [
      p(
        'M16.3 4.26a1.72 1.72 0 0 1 1.72 1.72v12.9a0.86 0.86 0 0 1 -1.29 0.75l-3.88 -2.22a1.72 1.72 0 0 0 -1.71 0l-3.88 2.22A0.86 0.86 0 0 1 5.98 18.88V5.98a1.72 1.72 0 0 1 1.72 -1.72Z',
        {
          wash: true,
          fillTone: 'blue',
          strokeTone: 'blue',
          join: 'round',
        },
      ),
      l(9.5, 8.5, 14.5, 8.5, { w: 1.25, op: 0.6, strokeTone: 'cyan' }),
    ]),
  ]),
  rail24('bookmarks', '多分组自选集', [
    p('M9.48 4.44h6.72a1.68 1.68 0 0 1 1.68 1.68v10.08', {
      w: 1.35,
      op: 0.58,
      strokeTone: 'cyan',
      fx: 'sheet-back',
    }),
    p(
      'M14.52 6.96a1.68 1.68 0 0 1 1.68 1.68v10.92a0.84 0.84 0 0 1 -1.26 0.73l-2.95 -1.69a1.68 1.68 0 0 0 -1.67 0l-2.95 1.69A0.84 0.84 0 0 1 6.12 19.56V8.64a1.68 1.68 0 0 1 1.68 -1.68Z',
      {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
        fx: 'sheet-front',
      },
    ),
  ]),
  rail24('book-2', '盘口与成交深度', [
    l(12, 4.5, 12, 19.5, { w: 1.15, dash: '2 2', op: 0.42 }),
    p('M3.8 19.2V13.5H7.2V10.2H10.4V19.2Z', {
      wash: true,
      fillTone: 'up',
      strokeTone: 'up',
      join: 'round',
      fx: 'ob-bid',
      ox: 7.1,
      oy: 19.2,
    }),
    p('M20.2 19.2V6.8H16.8V11.6H13.6V19.2Z', {
      wash: true,
      fillTone: 'down',
      strokeTone: 'down',
      join: 'round',
      fx: 'ob-ask',
      ox: 16.9,
      oy: 19.2,
    }),
  ]),
  rail24('stack-2', '对象树与图层管理', [
    p(
      'M12.71 3.55a1.72 1.72 0 0 0 -1.43 0L3.92 6.91a0.86 0.86 0 0 0 0 1.57l7.38 3.36a1.72 1.72 0 0 0 1.43 0l7.38 -3.35a0.86 0.86 0 0 0 0 -1.57Z',
      {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
        fx: 'arrow-u',
      },
    ),
    p(
      'M3.4 12a0.86 0.86 0 0 0 0.5 0.78l7.4 3.36a1.72 1.72 0 0 0 1.42 0l7.38 -3.35A0.86 0.86 0 0 0 20.6 12',
      { w: 1.35, op: 0.72, strokeTone: 'cyan', join: 'round' },
    ),
    p(
      'M3.4 16.3a0.86 0.86 0 0 0 0.5 0.78l7.4 3.36a1.72 1.72 0 0 0 1.42 0l7.38 -3.35A0.86 0.86 0 0 0 20.6 16.3',
      {
        w: 1.3,
        op: 0.52,
        strokeTone: 'cyan',
        join: 'round',
        fx: 'arrow-d',
      },
    ),
  ]),
  rail24('calendar', '全球宏观与财报日历', [
    r(3.8, 5.2, 16.4, 4.3, 1.5, { w: 0, wash: true, fillTone: 'blue' }),
    r(3.8, 5.2, 16.4, 15, 2.2, { strokeTone: 'blue' }),
    p('M8.2 3.5V6.8M15.8 3.5V6.8M3.8 9.5H20.2', { w: 1.35, op: 0.75, strokeTone: 'cyan' }),
    c(8.5, 13.5, 1.2, { fillSolid: true, fillTone: 'cyan' }),
    c(12, 13.5, 1.2, { fillSolid: true, fillTone: 'blue' }),
    c(15.5, 16.8, 1.2, { fillSolid: true, fillTone: 'up' }),
  ]),
  rail24('radar-2', '全市场筛选雷达', [
    c(12, 12, 8.2, { strokeTone: 'blue' }),
    c(12, 12, 4.4, { w: 1.15, op: 0.45, strokeTone: 'cyan' }),
    g(
      'sweep',
      [
        p('M12 12L17.8 6.2A8.2 8.2 0 0 1 20.2 12Z', { w: 0, wash: true, fillTone: 'cyan' }),
        l(12, 12, 17.8, 6.2, { strokeTone: 'cyan' }),
      ],
      { ox: 12, oy: 12 },
    ),
    c(15.4, 8.6, 1.35, { fillSolid: true, fillTone: 'up', stagger: 2 }),
    c(12, 12, 1.1, { fillSolid: true, fillTone: 'blue' }),
  ]),
  rail24('chart-treemap', '板块涨跌热力矩阵', [
    r(3.8, 4.5, 9.2, 9.2, 1.5, {
      wash: true,
      fillTone: 'up',
      strokeTone: 'up',
      fx: 'sheet-back',
    }),
    r(15, 4.5, 5.2, 5.4, 1.3, {
      wash: true,
      fillTone: 'down',
      strokeTone: 'down',
      fx: 'sheet-front',
    }),
    r(15, 11.9, 5.2, 7.6, 1.3, { op: 0.75, strokeTone: 'blue' }),
    r(3.8, 15.7, 9.2, 3.8, 1.3, { op: 0.62, strokeTone: 'cyan' }),
  ]),
  rail24('strategy-curve', '策略回测净值', [
    p('M3.8 4.8V19.2H20.2', { w: 1.3, op: 0.52 }),
    poly('5.6,16.8 9.6,12.6 13,14.5 19.4,6.6 19.4,18.2 5.6,18.2', {
      w: 0,
      wash: true,
      fillTone: 'up',
    }),
    p('M5.6 16.8L9.6 12.6L13 14.5L19.4 6.6', {
      strokeTone: 'up',
      join: 'round',
      fx: 'draw',
    }),
    c(19.4, 6.6, 1.5, { fillSolid: true, fillTone: 'up', stagger: 2 }),
  ]),
  rail24('settings-24', '图表设置 (侧栏 24px)', [
    p(
      'M10 5.24a2.01 2.01 0 0 1 4.01 0a2.01 2.01 0 0 0 2.85 1.65a2.01 2.01 0 0 1 2 3.47a2.01 2.01 0 0 0 0 3.29a2.01 2.01 0 0 1 -2 3.47a2.01 2.01 0 0 0 -2.85 1.65a2.01 2.01 0 0 1 -4.01 0a2.01 2.01 0 0 0 -2.86 -1.65a2.01 2.01 0 0 1 -2 -3.47a2.01 2.01 0 0 0 0 -3.29A2.01 2.01 0 0 1 7.14 6.88a2.01 2.01 0 0 0 2.85 -1.65Z',
      {
        strokeTone: 'blue',
        fx: 'gear',
        ox: 12,
        oy: 12,
      },
    ),
    c(12, 12, 2.75, {
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
      fx: 'gear-core',
      ox: 12,
      oy: 12,
    }),
  ]),
  // ── 绘图工具栏与顶栏状态控制（12 枚） ────────────────────────────────
  toolbar24('magnet', '弱磁吸 (OHLC)', [
    g('arrow-u', [
      p('M5.5 5.5H9.5V12.5A2.5 2.5 0 0 0 14.5 12.5V5.5H18.5V12.5A6.5 6.5 0 0 1 5.5 12.5Z', {
        wash: true,
        fillTone: 'blue',
        strokeTone: 'blue',
        join: 'round',
      }),
      p('M5.5 9H9.5M14.5 9H18.5', { w: 1.3, op: 0.65, strokeTone: 'cyan' }),
    ]),
  ]),
  toolbar24('magnet-filled', '强磁吸', [
    g('arrow-u', [
      p('M5.5 7.5H9.5V13.5A2.5 2.5 0 0 0 14.5 13.5V7.5H18.5V13.5A6.5 6.5 0 0 1 5.5 13.5Z', {
        wash: true,
        fillTone: 'cyan',
        strokeTone: 'cyan',
        join: 'round',
      }),
      p('M5.5 10.8H9.5M14.5 10.8H18.5', { w: 1.3, op: 0.72, strokeTone: 'cyan' }),
    ]),
    g(
      'badge-pop',
      [p('M12.6 2.5L10.8 5.2H13.2L11.4 7.9', { w: 1.3, strokeTone: 'gold', join: 'round' })],
      {
        ox: 12,
        oy: 5.2,
      },
    ),
  ]),
  toolbar24('magnet-off', '关闭磁吸', [
    p('M5.5 9.5V12.5A6.5 6.5 0 0 0 16.2 17.4M18.5 13.5V5.5H14.5V11M9.5 6V5.5H6', {
      op: 0.62,
      join: 'round',
    }),
    p('M4.2 4.2L19.8 19.8', { strokeTone: 'down', fx: 'draw' }),
  ]),
  toolbar24('pencil', '连续绘图模式', [
    g(
      'write',
      [
        p(
          'M19.8 7.59a0.85 0.85 0 0 0 -3.39 -3.39L5.07 15.55a1.7 1.7 0 0 0 -0.42 0.71l-1.12 3.7a0.42 0.42 0 0 0 0.53 0.53l3.7 -1.12a1.7 1.7 0 0 0 0.71 -0.42Z',
          {
            wash: true,
            fillTone: 'gold',
            strokeTone: 'gold',
            join: 'round',
          },
        ),
        p('M14.55 6.05l3.4 3.4', { w: 1.35, op: 0.68, strokeTone: 'cyan' }),
      ],
      { ox: 4.35, oy: 19.65 },
    ),
  ]),
  toolbar24('lock', '已锁定全部图元', [
    p('M8 11V7.5A4 4 0 0 1 16 7.5V11', {
      strokeTone: 'gold',
      fx: 'shackle',
      ox: 12,
      oy: 11,
    }),
    g('lock-body', [
      r(5, 11, 14, 9.2, 2.2, { wash: true, fillTone: 'gold', strokeTone: 'gold' }),
      l(12, 14.5, 12, 16.8, { strokeTone: 'gold' }),
    ]),
  ]),
  toolbar24('lock-open', '未锁定图元', [
    p('M8 11V7.5A4 4 0 0 1 15.85 6.2', {
      strokeTone: 'cyan',
      fx: 'shackle',
      ox: 8,
      oy: 11,
    }),
    g('lock-body', [
      r(5, 11, 14, 9.2, 2.2, { wash: true, fillTone: 'blue', strokeTone: 'blue' }),
      l(12, 14.5, 12, 16.8, { op: 0.68, strokeTone: 'cyan' }),
    ]),
  ]),
  toolbar24('eye-24', '显示所有图元', [
    p(
      'M3.45 12.3a0.86 0.86 0 0 1 0 -0.6a9.24 9.24 0 0 1 17.09 0a0.86 0.86 0 0 1 0 0.6a9.24 9.24 0 0 1 -17.09 0Z',
      {
        strokeTone: 'blue',
        join: 'round',
        fx: 'eye-shell',
        ox: 12,
        oy: 12,
      },
    ),
    c(12, 12, 2.65, {
      wash: true,
      fillTone: 'cyan',
      strokeTone: 'cyan',
      fx: 'eye-pupil',
      ox: 12,
      oy: 12,
    }),
  ]),
  toolbar24('eye-off-24', '隐藏所有图元', [
    p(
      'M10.91 6.05a9.24 9.24 0 0 1 9.64 5.65a0.86 0.86 0 0 1 0 0.6a9.24 9.24 0 0 1 -1.24 2.14M16.71 16.73a9.24 9.24 0 0 1 -13.26 -4.43a0.86 0.86 0 0 1 0 -0.6a9.24 9.24 0 0 1 3.82 -4.42',
      { op: 0.68, join: 'round' },
    ),
    p('M13.79 13.86a2.58 2.58 0 0 1 -3.65 -3.65', { w: 1.35, op: 0.55 }),
    p('M3.4 3.4L20.6 20.6', { strokeTone: 'down', fx: 'draw' }),
  ]),
  toolbar24('eraser', '清除画线或指标', [
    g(
      'write',
      [
        p(
          'M7.75 19.65l-3.65 -3.65a2.04 2.04 0 0 1 0 -2.89l8.16 -8.16a2.04 2.04 0 0 1 2.89 0l4.76 4.76a2.04 2.04 0 0 1 0 2.89L12.85 19.65Z',
          {
            wash: true,
            fillTone: 'danger',
            strokeTone: 'danger',
            join: 'round',
          },
        ),
        p('M6.22 11.32l7.31 7.31', { w: 1.25, op: 0.6, strokeTone: 'danger' }),
      ],
      { ox: 8, oy: 19 },
    ),
    p('M12.85 19.65h6.8', { w: 1.35, op: 0.65, strokeTone: 'danger', fx: 'draw' }),
  ]),
  toolbar24('trash-24', '删除全部', [
    g(
      'lid',
      [
        p('M4 6.5H20M8.5 6.5V4.5A1.5 1.5 0 0 1 10 3H14A1.5 1.5 0 0 1 15.5 4.5V6.5', {
          strokeTone: 'danger',
          join: 'round',
        }),
      ],
      {
        ox: 12,
        oy: 6.5,
      },
    ),
    g(
      'bin',
      [
        p('M18 6.5V18.5A2 2 0 0 1 16 20.5H8A2 2 0 0 1 6 18.5V6.5', {
          wash: true,
          fillTone: 'danger',
          strokeTone: 'danger',
          join: 'round',
        }),
        p('M10.25 10.5V16.5M13.75 10.5V16.5', { w: 1.25, op: 0.58, strokeTone: 'danger' }),
      ],
      { ox: 12, oy: 20.5 },
    ),
  ]),
  toolbar18('arrow-back-up', '撤销 (Undo)', [
    g(
      'arc-ccw',
      [
        p('M6.96 10.36L3.56 6.96l3.4 -3.4', { strokeTone: 'cyan', join: 'round' }),
        p('M3.56 6.96h7.14a3.74 3.74 0 0 1 3.74 3.74a3.74 3.74 0 0 1 -3.74 3.74H8.32', {
          strokeTone: 'blue',
        }),
      ],
      { ox: 9, oy: 10 },
    ),
  ]),
  toolbar18('arrow-forward-up', '重做 (Redo)', [
    g(
      'arc-cw',
      [
        p('M11.04 10.36l3.4 -3.4l-3.4 -3.4', { strokeTone: 'cyan', join: 'round' }),
        p('M14.44 6.96H7.3A3.74 3.74 0 0 0 3.56 10.7A3.74 3.74 0 0 0 7.3 14.44H9.68', {
          strokeTone: 'blue',
        }),
      ],
      { ox: 9, oy: 10 },
    ),
  ]),
]
