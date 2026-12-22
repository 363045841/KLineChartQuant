/** 验证单轴锚点图元的命中检测。 */
import { describe, expect, it } from 'vitest'
import {
  createDisjointChannelDrawing,
  createDrawingAdapter,
  createDrawingObject,
  createFlatLineDrawing,
  createFourBarTimelineAdapter,
  createParallelChannelDrawing,
  FOUR_BAR_TIMESTAMPS,
} from '../../__tests__/helpers/drawingTestKit'
import { LINE_LABEL_NORMAL_OFFSET } from '../../geometry/impl/labelLayout'
import { requireDrawingType } from '../../shape/registry'
import type { DrawingObject } from '../../types'
import { HitTester } from '../impl/HitTester'

/** 创建垂直线命中检测所需的最小图表适配器。 */
function createAdapter() {
  return createDrawingAdapter({
    viewport: {
      getViewport: () => ({ scrollLeft: 0, plotWidth: 300, plotHeight: 240 }),
      getXAtLogicalIndex: () => 137,
      getLogicalIndexAtTimestamp: () => 0,
      priceToY: (_paneId: string, price: number) => price,
      getPaneInfo: () => ({ paneId: 'main', top: 0, height: 240, isLogAxis: false }),
    },
  })
}

/** 创建具有不同横坐标的两锚点命中测试适配器。 */
function createLineAdapter() {
  return createDrawingAdapter({
    viewport: {
      getViewport: () => ({ scrollLeft: 0, plotWidth: 300, plotHeight: 240 }),
      getDrawingData: () => [{ timestamp: 1000 }, { timestamp: 2000 }],
      getDrawingTimestampAtLogicalIndex: (index) => [1000, 2000][index] ?? null,
      getXAtLogicalIndex: (index: number) => (index === 0 ? 20 : 220),
      getLogicalIndexAtTimestamp: (timestamp: number) => (timestamp === 1_000 ? 0 : 1),
      priceToY: (_paneId: string, price: number) => price,
      getPaneInfo: () => ({ paneId: 'main', top: 30, height: 240, isLogAxis: false }),
    },
  })
}

/** 通道锚点 i 的屏幕 X。 */
function anchorScreenX(index: number): number {
  return index * 50 + 20
}

/** 通道锚点 i 的屏幕 Y（价格 (i+1)*10，y = 200 - price）。 */
function anchorScreenY(index: number): number {
  return 200 - (index + 1) * 10
}

/** 构造通道类夹具共用的适配器：索引 i → x = i*50+20，y = 200 - price。 */
function createChannelAdapter() {
  return createFourBarTimelineAdapter({ getXAtLogicalIndex: anchorScreenX })
}

/** 四锚点平行通道夹具：0/1 为第一条线，2/3 为第二条线。 */
function createChannelFixture() {
  const drawing = createParallelChannelDrawing({
    anchors: FOUR_BAR_TIMESTAMPS.map((time, index) => ({
      id: `a${index}`,
      type: 'point' as const,
      time,
      price: (index + 1) * 10,
    })),
  })
  return { drawing, adapter: createChannelAdapter() }
}

/** 平滑顶底夹具：0/1 为斜线两端，2/3 为水平线两端。 */
function createFlatLineFixture() {
  return { drawing: createFlatLineDrawing(), adapter: createChannelAdapter() }
}

/** 不相交通道夹具：0/1 为第一条线，2/3 为第二条线。 */
function createDisjointChannelFixture() {
  const drawing = createDisjointChannelDrawing({
    anchors: [
      { id: 'p1', type: 'point' as const, time: FOUR_BAR_TIMESTAMPS[0]!, price: 100 },
      { id: 'p2', type: 'point' as const, time: FOUR_BAR_TIMESTAMPS[1]!, price: 120 },
      { id: 'p3', type: 'point' as const, time: FOUR_BAR_TIMESTAMPS[0]!, price: 60 },
      { id: 'p4', type: 'point' as const, time: FOUR_BAR_TIMESTAMPS[1]!, price: 40 },
    ],
  })
  return { drawing, adapter: createChannelAdapter() }
}

describe('HitTester', () => {
  it('hits a vertical anchor along its full height', () => {
    const drawing: DrawingObject = {
      id: 'vertical',
      kind: 'vertical-line',
      paneId: 'main',
      visible: true,
      anchors: [{ id: 'anchor', type: 'vertical', time: 1_000 }],
      params: {},
      style: { stroke: '#2962ff' },
    }

    expect(new HitTester().hitTest(137, 120, [drawing], createAdapter())).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'move',
      isBackground: false,
    })
  })

  it('hits the edge handle of a selected horizontal line, and the body otherwise', () => {
    const drawing: DrawingObject = {
      id: 'horizontal',
      kind: 'horizontal-line',
      paneId: 'main',
      visible: true,
      anchors: [{ id: 'anchor', type: 'horizontal', price: 100 }],
      params: {},
      style: { stroke: '#2962ff' },
    }
    const tester = new HitTester()

    // priceToY 为恒等映射、绘图区宽 300：手柄在右侧内边距 (260, 100)。
    expect(tester.hitTest(260, 100, [drawing], createAdapter(), new Set(['horizontal']))).toEqual({
      drawing,
      target: { type: 'anchor', index: 0 },
      cursor: 'ns-resize',
      isBackground: false,
    })
    // 未选中不出手柄：同一位置按线身命中。
    expect(tester.hitTest(260, 100, [drawing], createAdapter())).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'move',
      isBackground: false,
    })
  })

  it('hits the edge handle of a selected vertical line, and the body otherwise', () => {
    const drawing: DrawingObject = {
      id: 'vertical',
      kind: 'vertical-line',
      paneId: 'main',
      visible: true,
      anchors: [{ id: 'anchor', type: 'vertical', time: 1_000 }],
      params: {},
      style: { stroke: '#2962ff' },
    }
    const tester = new HitTester()

    // 锚点 X 恒为 137、Pane 高 240：手柄在下方内边距 (137, 200)。
    expect(tester.hitTest(137, 200, [drawing], createAdapter(), new Set(['vertical']))).toEqual({
      drawing,
      target: { type: 'anchor', index: 0 },
      cursor: 'ew-resize',
      isBackground: false,
    })
    expect(tester.hitTest(137, 200, [drawing], createAdapter())).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'move',
      isBackground: false,
    })
  })

  it('returns the Fibonacci line label target at its offset anchor', () => {
    const drawing: DrawingObject = {
      id: 'fib',
      kind: 'fib-retracement',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'a', type: 'point', time: 1_000, price: 40 },
        { id: 'b', type: 'point', time: 2_000, price: 140 },
      ],
      labels: { 'level:3': { text: '50% text', position: 'center' } },
      params: {},
      style: { stroke: '#2962ff' },
    }

    // 默认梯子的 50% 位于索引 3；中点在 y=90，上侧法线偏移 6px 后为 y=84，再加 paneTop=30。
    expect(new HitTester().findLabelTarget(120, 84, [drawing], createLineAdapter())).toEqual({
      drawingId: 'fib',
      target: 'level:3',
      x: 120,
      y: 114,
      rotation: 0,
      text: '50% text',
      position: 'center',
      align: 'center',
      baseline: 'bottom',
      fontSize: 12,
    })
  })

  it('uses the two anchors rather than the extended ray for a label target', () => {
    const drawing: DrawingObject = {
      id: 'ray',
      kind: 'ray',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'a', type: 'point', time: 1_000, price: 40 },
        { id: 'b', type: 'point', time: 2_000, price: 140 },
      ],
      params: {},
      style: { stroke: '#2962ff' },
    }

    // 指针落在原始两锚点中点：命中锚点应仍在原线段法线外侧，而非延长线上。
    const target = new HitTester().findLabelTarget(120, 90, [drawing], createLineAdapter())
    const rotation = Math.atan2(100, 200)
    expect(target).toMatchObject({ drawingId: 'ray', target: 'line' })
    expect(target!.x).toBeCloseTo(120 + Math.sin(rotation) * LINE_LABEL_NORMAL_OFFSET, 5)
    expect(target!.y).toBeCloseTo(90 - Math.cos(rotation) * LINE_LABEL_NORMAL_OFFSET + 30, 5)
  })

  it('places a below-line label hotspot on the same side as the rendered text', () => {
    const drawing: DrawingObject = {
      id: 'below', kind: 'trend-line', paneId: 'main', visible: true,
      anchors: [
        { id: 'a', type: 'point', time: 1000, price: 90 },
        { id: 'b', type: 'point', time: 2000, price: 90 },
      ],
      labels: { line: { text: '下方标签', position: 'center', side: 'below' } },
      params: {}, style: { stroke: '#2962ff' },
    }
    const target = new HitTester().findLabelTarget(120, 105, [drawing], createLineAdapter())
    expect(target).toMatchObject({ x: 120, y: 126, baseline: 'top', text: '下方标签' })
  })

  it('returns a text target at the center of a filled rectangle', () => {
    const drawing: DrawingObject = {
      id: 'rectangle',
      kind: 'rectangle',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'tl', type: 'point', time: 1_000, price: 140 },
        { id: 'tr', type: 'point', time: 2_000, price: 140 },
        { id: 'br', type: 'point', time: 2_000, price: 40 },
        { id: 'bl', type: 'point', time: 1_000, price: 40 },
      ],
      labels: { inside: { text: '区域文本', position: 'center' } },
      params: {},
      style: { stroke: '#2962ff' },
    }

    expect(new HitTester().findLabelTarget(120, 90, [drawing], createLineAdapter())).toMatchObject({
      drawingId: 'rectangle',
      target: 'inside',
      x: 120,
      y: 120,
      text: '区域文本',
      align: 'center',
      baseline: 'middle',
      fontSize: 12,
    })
  })

  it('opens the inline editor when hovering over text entered in the settings dialog', () => {
    const drawing: DrawingObject = {
      id: 'line-text',
      kind: 'trend-line',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'a', type: 'point', time: 1_000, price: 100 },
        { id: 'b', type: 'point', time: 2_000, price: 100 },
      ],
      labels: { line: { text: 'Settings dialog label', position: 'start' } },
      params: {},
      style: { stroke: '#2962ff' },
    }
    const tester = new HitTester()
    // More than 18px from the start anchor, but inside the drawn text.
    expect(tester.findLabelTarget(70, 80, [drawing], createLineAdapter())).toMatchObject({
      drawingId: 'line-text',
      text: 'Settings dialog label',
      position: 'start',
    })
  })

  it('hits text near the edge of a filled drawing', () => {
    const drawing: DrawingObject = {
      id: 'area-text',
      kind: 'rectangle',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'tl', type: 'point', time: 1_000, price: 140 },
        { id: 'tr', type: 'point', time: 2_000, price: 140 },
        { id: 'br', type: 'point', time: 2_000, price: 40 },
        { id: 'bl', type: 'point', time: 1_000, price: 40 },
      ],
      labels: { inside: { text: 'Long rectangle label', position: 'end' } },
      params: {},
      style: { stroke: '#2962ff' },
    }
    expect(new HitTester().findLabelTarget(60, 90, [drawing], createLineAdapter())).toMatchObject({
      drawingId: 'area-text',
      target: 'inside',
      text: 'Long rectangle label',
    })
  })

  it('hits every persisted anchor of a parallel channel, including the derived fourth', () => {
    const { drawing, adapter } = createChannelFixture()

    // 锚点 i 的屏幕位置为 (i*50+20, 200 - price)，四个点均应可命中拖动。
    for (let index = 0; index < drawing.anchors.length; index++) {
      expect(
        new HitTester().hitTest(anchorScreenX(index), anchorScreenY(index), [drawing], adapter),
      ).toEqual({
        drawing,
        target: { type: 'anchor', index },
        cursor: 'default',
        isBackground: false,
      })
    }
  })

  it.each([
    {
      name: 'parallel channel',
      fixture: createChannelFixture,
      points: [
        [45, 185],
        [145, 165],
      ],
    },
    {
      name: 'flat line',
      fixture: createFlatLineFixture,
      points: [
        [45, 80],
        [45, 140],
      ],
    },
    {
      name: 'disjoint channel',
      fixture: createDisjointChannelFixture,
      points: [
        [45, 90],
        [45, 150],
      ],
    },
  ])('$name：指针落在线上时命中图元本体', ({ fixture, points }) => {
    const { drawing, adapter } = fixture()
    const tester = new HitTester()

    for (const [x, y] of points) {
      expect(tester.hitTest(x, y, [drawing], adapter)).toEqual({
        drawing,
        target: { type: 'all' },
        cursor: 'move',
        isBackground: false,
      })
    }
  })

  /**
   * 构造满足通道不变量的填充命中夹具；锚点顺序与物化结果一致。
   * 平行通道同端同 X（0↔2、1↔3），不相交通道同 X 配对相反（0↔3、1↔2）。
   */
  function createFillFixture(
    kind: 'parallel-channel' | 'disjoint-channel',
    anchors: ReadonlyArray<{ time: number; price: number }>,
  ): DrawingObject {
    return {
      id: kind,
      kind,
      paneId: 'main',
      visible: true,
      anchors: anchors.map((anchor, index) => ({
        id: `a${index}`,
        type: 'point' as const,
        ...anchor,
      })),
      params: {},
      style: { stroke: '#2962ff' },
    }
  }

  /**
   * 填充内部采样点：
   * - 平行通道三条水平线在 y=90/120/150，105 与它们和四个锚点都超过命中半径；
   * - 平滑顶底是 y=80/140 两条线，110 取包围盒中心；
   * - 不相交通道第二条线反向环绕，80 仍落在填充内。
   */
  it.each([
    {
      name: 'parallel channel',
      fixture: () => ({
        drawing: createFillFixture('parallel-channel', [
          { time: 500, price: 100 },
          { time: 1_000, price: 120 },
          { time: 500, price: 60 },
          { time: 1_000, price: 40 },
        ]),
        adapter: createChannelAdapter(),
      }),
      point: [45, 105],
    },
    {
      name: 'flat line',
      fixture: createFlatLineFixture,
      point: [45, 110],
    },
    {
      name: 'disjoint channel',
      fixture: () => ({
        drawing: createFillFixture('disjoint-channel', [
          { time: 500, price: 100 },
          { time: 1_000, price: 80 },
          { time: 1_000, price: 140 },
          { time: 500, price: 160 },
        ]),
        adapter: createChannelAdapter(),
      }),
      point: [45, 80],
    },
  ])('$name：填充内部是背景，远离所有线与锚点', ({ fixture, point }) => {
    const { drawing, adapter } = fixture()
    expect(new HitTester().hitTest(point[0], point[1], [drawing], adapter)).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'default',
      isBackground: true,
    })
  })

  it('hits the line midpoint handle of a selected drawing, and the body otherwise', () => {
    const { drawing, adapter } = createFlatLineFixture()
    const selected = new Set([drawing.id])

    // 斜线中点 (45, 80)、水平线中点 (45, 140)：命中报告线在 LINES 表中的下标。
    expect(new HitTester().hitTest(45, 80, [drawing], adapter, selected)).toEqual({
      drawing,
      target: { type: 'line-handle', lineIndex: 0 },
      cursor: 'ns-resize',
      isBackground: false,
    })
    expect(new HitTester().hitTest(45, 140, [drawing], adapter, selected)).toEqual({
      drawing,
      target: { type: 'line-handle', lineIndex: 1 },
      cursor: 'ns-resize',
      isBackground: false,
    })
    // 手柄只在选中态可见：未选中时中点按线身命中 → 整体拖拽。
    expect(new HitTester().hitTest(45, 80, [drawing], adapter)).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'move',
      isBackground: false,
    })
  })

  it('prefers a line label over the area center when both are in range', () => {
    const drawing: DrawingObject = {
      id: 'flat-rectangle',
      kind: 'rectangle',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'tl', type: 'point', time: 1_000, price: 80 },
        { id: 'tr', type: 'point', time: 2_000, price: 80 },
        { id: 'br', type: 'point', time: 2_000, price: 100 },
        { id: 'bl', type: 'point', time: 1_000, price: 100 },
      ],
      labels: { bottom: { text: '边文本', position: 'center' } },
      params: {},
      style: { stroke: '#2962ff' },
    }

    // 指针落在底边文字锚点上，区域中心（距 4px）也在热点半径内：line 优先。
    expect(new HitTester().findLabelTarget(120, 94, [drawing], createLineAdapter())).toMatchObject({
      drawingId: 'flat-rectangle',
      target: 'bottom',
      x: 120,
      y: 124,
      text: '边文本',
      align: 'center',
      baseline: 'bottom',
    })
  })
})

describe('shape body hit testing', () => {
  /** 圆心 (20,100)、半径 40 的圆；内部点与圆周都应命中，远处不命中。 */
  const circle: DrawingObject = {
    id: 'circle',
    kind: 'circle',
    paneId: 'main',
    visible: true,
    anchors: [
      { id: 'center', type: 'point', time: 1_000, price: 100 },
      { id: 'edge', type: 'point', time: 1_000, price: 140 },
    ],
    params: {},
    style: { stroke: '#2962ff' },
  }

  it('圆的内部是背景，圆周是本体，外部不命中', () => {
    const tester = new HitTester()
    expect(tester.hitTest(40, 100, [circle], createLineAdapter())).toMatchObject({
      drawing: circle,
      isBackground: true,
    })
    expect(tester.hitTest(60, 100, [circle], createLineAdapter())).toMatchObject({
      drawing: circle,
      isBackground: false,
    })
    expect(tester.hitTest(200, 100, [circle], createLineAdapter())).toBeNull()
  })

  it('文本图元按文字块命中，远处不命中', () => {
    const label: DrawingObject = {
      id: 'text',
      kind: 'label',
      paneId: 'main',
      visible: true,
      anchors: [{ id: 'anchor', type: 'point', time: 1_000, price: 100 }],
      labels: { inside: { text: '文本', position: 'start' } },
      text: { value: '文本内容', align: 'left', verticalAlign: 'middle' },
      params: {},
      style: { stroke: '#2962ff' },
    }
    const tester = new HitTester()
    // 锚点 (20,100)，文字块从锚点向右展开；(45,100) 在文字块内且超出锚点手柄半径。
    expect(tester.hitTest(45, 100, [label], createLineAdapter())).toMatchObject({
      drawing: label,
      isBackground: false,
    })
    expect(tester.hitTest(100, 100, [label], createLineAdapter())).toBeNull()
  })

  it('闭合与开放形状的内部都是 inside 文本热点', () => {
    const arc: DrawingObject = {
      id: 'arc',
      kind: 'arc',
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'a', type: 'point', time: 1_000, price: 100 },
        { id: 'b', type: 'point', time: 2_000, price: 100 },
        { id: 'apex', type: 'point', time: 1_500, price: 0 },
      ],
      params: {},
      style: { stroke: '#2962ff' },
    }
    const tester = new HitTester()
    // 圆心 (20,100)：包围盒中心即文字热点。
    expect(tester.findLabelTarget(25, 100, [circle], createLineAdapter())?.target).toBe('inside')
    // 弧的包围盒中心 (120,50)。
    expect(tester.findLabelTarget(120, 50, [arc], createLineAdapter())?.target).toBe('inside')
  })
})

describe('fill hit surfaces', () => {
  /** fib 命中适配器：x 20 → 220、y 即价格，Pane 高 400 容下 0%~100% 档位。 */
  function createFibAdapter() {
    return createDrawingAdapter({
      viewport: {
        getViewport: () => ({ scrollLeft: 0, plotWidth: 300, plotHeight: 400 }),
        getDrawingData: () => [{ timestamp: 1000 }, { timestamp: 2000 }],
        getDrawingTimestampAtLogicalIndex: (index) => [1000, 2000][index] ?? null,
        getXAtLogicalIndex: (index: number) => (index === 0 ? 20 : 220),
        getLogicalIndexAtTimestamp: (timestamp: number) => (timestamp === 1_000 ? 0 : 1),
        priceToY: (_paneId: string, price: number) => price,
        getPaneInfo: () => ({ paneId: 'main', top: 0, height: 400, isLogAxis: false }),
      },
    })
  }

  /** 两锚点 fib：价格 100 → 300，y 即价格，x 20 → 220。 */
  function fibDrawing(): DrawingObject {
    return createDrawingObject({
      id: 'fib',
      kind: 'fib-retracement',
      anchors: [
        { id: 'a', type: 'point', time: 1_000, price: 100 },
        { id: 'b', type: 'point', time: 2_000, price: 300 },
      ],
    })
  }

  /** 四角矩形：屏幕范围 x 20..220、y 60..140。 */
  function rectDrawing(overrides: Partial<DrawingObject> = {}): DrawingObject {
    return createDrawingObject({
      id: 'rect',
      kind: 'rectangle',
      anchors: [
        { id: 'tl', type: 'point', time: 1_000, price: 140 },
        { id: 'tr', type: 'point', time: 2_000, price: 140 },
        { id: 'br', type: 'point', time: 2_000, price: 60 },
        { id: 'bl', type: 'point', time: 1_000, price: 60 },
      ],
      ...overrides,
    })
  }

  it('fib 的档位之间填充是背景，档位线仍是本体', () => {
    const drawing = fibDrawing()
    const adapter = createFibAdapter()
    const tester = new HitTester()
    // 默认 0 档在第二锚点：0 档 y=300，23.6% 档 y=252.8；275 落在两线之间的空白。
    expect(tester.hitTest(160, 275, [drawing], adapter)).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'default',
      isBackground: true,
    })
    expect(tester.hitTest(160, 300, [drawing], adapter)).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'move',
      isBackground: false,
    })
  })

  it('fib 档位使用浏览器 rgb 黑色时仍可命中，不因背景填充颜色抛错', () => {
    const defaults = requireDrawingType('fib-retracement').params.defaults()
    const levels = Array.isArray(defaults.levels) ? defaults.levels : []
    const drawing = {
      ...fibDrawing(),
      params: {
        ...defaults,
        background: true,
        levels: levels.map((level) =>
          level.ratio === 1 ? { ...level, color: 'rgb(0, 0, 0)' } : level,
        ),
      },
    }
    const adapter = createFibAdapter()
    expect(new HitTester().hitTest(160, 300, [drawing], adapter)).toEqual({
      drawing,
      target: { type: 'all' },
      cursor: 'move',
      isBackground: false,
    })
  })

  it('矩形填充未选中是背景，选中后升格为本体', () => {
    const drawing = rectDrawing()
    const tester = new HitTester()
    expect(tester.hitTest(120, 100, [drawing], createLineAdapter())).toMatchObject({
      drawing,
      isBackground: true,
    })
    expect(
      tester.hitTest(120, 100, [drawing], createLineAdapter(), new Set([drawing.id])),
    ).toMatchObject({ drawing, isBackground: false })
  })

  it('背景填充不遮挡底层本体，同类命中取最顶层', () => {
    const line = createDrawingObject({
      id: 'line',
      kind: 'horizontal-line',
      zIndex: 1,
      anchors: [{ id: 'line-anchor', type: 'horizontal', price: 100 }],
    })
    const topLine = createDrawingObject({
      id: 'top-line',
      kind: 'horizontal-line',
      zIndex: 3,
      anchors: [{ id: 'top-anchor', type: 'horizontal', price: 100 }],
    })
    const rect = rectDrawing({ zIndex: 2 })
    const tester = new HitTester()

    // 矩形填充盖在线的上层，但背景不压本体。
    expect(tester.hitTest(120, 100, [rect, line], createLineAdapter())).toMatchObject({
      drawing: line,
      isBackground: false,
    })
    // 两条线同类命中：zIndex 更大者胜出。
    expect(tester.hitTest(120, 100, [line, topLine], createLineAdapter())).toMatchObject({
      drawing: topLine,
      isBackground: false,
    })
  })
})
