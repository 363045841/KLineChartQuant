// 本文件验证绘图文档将声明式 CRUD 原子提交到 drawingState。

import { describe, expect, it } from 'vitest'
import { DEFAULT_DRAWING_FONT_SIZE, DEFAULT_DRAWING_STROKE } from '@/foundation/tokens/index.js'
import { createDrawingDocumentFixture as createDocument } from '../../__tests__/helpers/drawingDocumentFixture'
import { PREVIEW_ID } from '../../session/impl/DrawingSessionOverlay'
import type { PersistedDrawingAnchor } from '../../types.js'

/** 只改价格轴；垂直线没有价格，保持原样。 */
function withPrice(anchor: PersistedDrawingAnchor, price: number): PersistedDrawingAnchor {
  if (anchor.type === 'vertical') return anchor
  return { ...anchor, price }
}

/** 文档创建用例共用的显式样式；缺省字段由文档归一化补齐。 */
const CREATE_DRAWING_STYLE = { stroke: '#2962ff', strokeWidth: 1, strokeStyle: 'solid' } as const

describe('DrawingDocument', () => {
  it('creates a horizontal line from price without requiring chart data at an anchor time', () => {
    const { document } = createDocument()

    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 9 }],
    })

    expect(drawing.anchors).toEqual([expect.objectContaining({ price: 9 })])
  })

  it('创建时补齐样式声明中的默认值', () => {
    const { document } = createDocument()
    const line = document.createDrawing({
      kind: 'trend-line',
      paneId: 'main',
      style: { stroke: '#2962ff' },
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 2_000, price: 12 },
      ],
    })
    expect(line.style).toMatchObject({
      stroke: DEFAULT_DRAWING_STROKE,
      strokeWidth: 1,
      strokeStyle: 'solid',
      fontSize: DEFAULT_DRAWING_FONT_SIZE,
    })
    expect(line.style.textColor).toBe(DEFAULT_DRAWING_STROKE)

    const box = document.createDrawing({
      kind: 'rectangle',
      paneId: 'main',
      style: { stroke: '#2962ff' },
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 2_000, price: 12 },
      ],
    })
    expect(String(box.style.fill)).toMatch(/^#2962ff[0-9a-f]{2}$/)
  })

  it('新建图元默认所有周期可见', () => {
    const { document } = createDocument()

    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 9 }],
    })

    expect(drawing.timeframeVisibility).toEqual({ mode: 'all' })
  })

  it('文本图元创建时写入缺省文字内容，显式内容优先', () => {
    const { document } = createDocument()

    const fallback = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'label',
      paneId: 'main',
      anchors: [{ timestamp: 1_000, price: 9 }],
    })
    expect(fallback.text).toEqual({ value: '文本', align: 'left', verticalAlign: 'middle' })

    const custom = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'label',
      paneId: 'main',
      anchors: [{ timestamp: 2_000, price: 9 }],
      text: { value: '压力位' },
    })
    expect(custom.text).toEqual({ value: '压力位', align: 'left', verticalAlign: 'middle' })
  })

  it('更新文字只合并给出的排版字段', () => {
    const { document } = createDocument()
    const label = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'label',
      paneId: 'main',
      anchors: [{ timestamp: 1_000, price: 9 }],
      text: { value: '压力位' },
    })
    expect(
      document.updateDrawingFromInput(label.id, {
        text: { value: '支撑位', align: 'right' },
      })?.text,
    ).toEqual({ value: '支撑位', align: 'right', verticalAlign: 'middle' })
  })

  it.each([
    {
      name: '非文字种类写入文字',
      setup: (document: ReturnType<typeof createDocument>['document']) => () =>
        document.createDrawing({
          style: CREATE_DRAWING_STYLE,
          kind: 'trend-line',
          paneId: 'main',
          anchors: [
            { timestamp: 1_000, price: 10 },
            { timestamp: 2_000, price: 12 },
          ],
          text: { value: '非法' },
        }),
      pattern: /does not take text content/,
    },
    {
      name: '创建时未知参数键',
      setup: (document: ReturnType<typeof createDocument>['document']) => () =>
        document.createDrawing({
          style: CREATE_DRAWING_STYLE,
          kind: 'horizontal-line',
          paneId: 'main',
          anchors: [{ price: 10 }],
          params: { text: '非法' },
        }),
      pattern: /has no parameters; unexpected 'text'/,
    },
    {
      name: '创建时非法标签目标',
      setup: (document: ReturnType<typeof createDocument>['document']) => () =>
        document.createDrawing({
          style: CREATE_DRAWING_STYLE,
          kind: 'vertical-line',
          paneId: 'main',
          anchors: [{ timestamp: 1_000 }],
          labels: { top: { text: 'x', position: 'start' } },
        }),
      pattern: /Allowed targets: line/,
    },
    {
      name: '周期可见性缺少参考周期',
      setup: (document: ReturnType<typeof createDocument>['document']) => {
        const drawing = document.createDrawing({
          style: CREATE_DRAWING_STYLE,
          kind: 'horizontal-line',
          paneId: 'main',
          anchors: [{ price: 10 }],
        })
        return () =>
          document.applySettings([drawing.id], { timeframeVisibility: { mode: 'above' } })
      },
      pattern: /timeframeVisibility\.period.*mode is 'above'/,
    },
  ])('命令输入边界拒绝非法值：$name', ({ setup, pattern }) => {
    const { document } = createDocument()
    expect(setup(document)).toThrow(pattern)
  })

  it('参数更新按字段合并，未知参数与非法标签目标都拒绝', () => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'date-price-range',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 2_000, price: 12 },
      ],
      params: { showDate: false },
    })
    expect(
      document.updateDrawingFromInput(drawing.id, { params: { showPrice: false } })?.params,
    ).toMatchObject({ showDate: false, showPrice: false })
    expect(() => document.updateDrawingFromInput(drawing.id, { params: { bogus: true } })).toThrow(
      /Unknown parameter 'bogus'.*Allowed parameters: showPrice, showDate/,
    )
  })

  it.each([
    {
      name: '错误目标',
      kind: 'vertical-line' as const,
      anchors: [{ timestamp: 1_000 }] as const,
      run: (document: ReturnType<typeof createDocument>['document'], id: string) => () =>
        document.updateDrawingFromInput(id, {
          labels: { inside: { text: 'x', position: 'center' as const } },
        }),
      pattern: /Allowed targets: line/,
    },
    {
      name: '没有目标的种类',
      kind: 'label' as const,
      anchors: [{ timestamp: 2_000, price: 9 }] as const,
      run: (document: ReturnType<typeof createDocument>['document'], id: string) => () =>
        document.updateDrawingFromInput(id, { labels: { inside: null } }),
      pattern: /has no label targets/,
    },
  ])('标签目标按种类校验：$name', ({ kind, anchors, run, pattern }) => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind,
      paneId: 'main',
      anchors: [...anchors],
    })
    expect(run(document, drawing.id)).toThrow(pattern)
  })

  it('持久化加载兼容未知字段，命令输入仍严格拒绝', () => {
    const { document } = createDocument()
    const imported = {
      id: 'fib-imported',
      kind: 'fib-retracement' as const,
      paneId: 'main',
      visible: true,
      anchors: [
        { id: 'a', type: 'point' as const, time: 1_000, price: 10 },
        { id: 'b', type: 'point' as const, time: 2_000, price: 12 },
      ],
      params: {
        levels: [{ ratio: 0.5, color: '#fff', enabled: true, futureField: true }],
        futureParam: true,
      },
      style: CREATE_DRAWING_STYLE,
    }
    document.replaceDrawings([imported])
    expect(document.getDrawing(imported.id)?.params).toMatchObject({
      levels: [{ ratio: 0.5, enabled: true }],
    })
    expect(() =>
      document.createDrawing({
        style: CREATE_DRAWING_STYLE,
        kind: 'fib-retracement',
        paneId: 'main',
        anchors: [
          { timestamp: 1_000, price: 10 },
          { timestamp: 2_000, price: 12 },
        ],
        params: { futureParam: true },
      }),
    ).toThrow(/Unknown parameter 'futureParam'/)
  })

  it('persists the derived parallel-channel anchor and accepts it on drag', () => {
    const { document } = createDocument()

    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'parallel-channel',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 20 },
        { timestamp: 1_000, price: 30 },
      ],
    })

    // 第三个输入价格落在 3（次点 X），2（首点 X）按首两点增量反向回推为 20。
    expect(drawing.anchors).toHaveLength(4)
    expect(drawing.anchors[2]).toMatchObject({ time: 1_000, price: 20 })
    expect(drawing.anchors[3]).toMatchObject({ time: 1_000, price: 30 })

    const moved = drawing.anchors.map((anchor) =>
      anchor.type === 'vertical' ? anchor : withPrice(anchor, anchor.price + 1),
    )
    expect(document.commitDrawingDrag(drawing.id, moved)?.anchors[2]).toMatchObject({ price: 21 })
  })

  it('selects the new drawing and drops the previous selection', () => {
    const { state, document } = createDocument()

    const first = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 9 }],
    })
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([first.id])

    const second = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
    })
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([second.id])
  })

  it('creates an immutable drawing from time-price anchors', () => {
    const { state, document } = createDocument()

    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 12 },
      ],
    })

    expect(drawing.anchors).toMatchObject([
      { time: 1_000, price: 10 },
      { time: 1_000, price: 12 },
    ])
    expect(drawing.workspaceId).toBe('kline')
    expect(state.readonly.drawings.peek()).toEqual([drawing])
    expect(Object.isFrozen(drawing)).toBe(true)
  })

  it('stores user newlines as the shared literal drawing newline control code', () => {
    const { document } = createDocument()

    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 12 },
      ],
      labels: { line: { text: '支撑位\n跌破则止损', position: 'center' } },
    })

    expect(drawing.labels?.line?.text).toBe('支撑位\\n跌破则止损')
  })

  it('normalizes label newlines when updating and importing drawings', () => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 12 },
      ],
    })

    const updated = document.updateDrawing({
      ...drawing,
      labels: { line: { text: '更新\r\n标签', position: 'center' } },
    })
    expect(updated?.labels?.line?.text).toBe('更新\\n标签')

    document.replaceDrawings([
      {
        ...updated!,
        labels: { line: { text: '导入\n标签', position: 'center' } },
      },
    ])
    expect(document.getDrawing(drawing.id)?.labels?.line?.text).toBe('导入\\n标签')
  })

  it('标签补丁按目标合并，省略保持、null 删除', () => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'rectangle',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 2_000, price: 12 },
      ],
      labels: { inside: { text: '箱体', position: 'center' } },
    })

    expect(drawing.labels).toEqual({ inside: { text: '箱体', position: 'center' } })

    const updated = document.updateDrawingFromInput(drawing.id, {
      labels: { top: { text: '边', position: 'start' } },
    })
    expect(updated?.labels).toEqual({
      inside: { text: '箱体', position: 'center' },
      top: { text: '边', position: 'start' },
    })

    const removed = document.updateDrawingFromInput(drawing.id, { labels: { inside: null } })
    expect(removed?.labels).toEqual({ top: { text: '边', position: 'start' } })
  })

  it('保存任意绝对时间，文档不要求时间戳命中当前周期的 K 线', () => {
    const { document } = createDocument()

    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 4_000, price: 12 },
      ],
    })

    expect(drawing.anchors[1]).toMatchObject({ time: 4_000, price: 12 })
  })

  it('creates a drawing from absolute timestamps', () => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 12 },
      ],
    })

    expect(drawing.anchors).toMatchObject([
      { time: 1_000, price: 10 },
      { time: 1_000, price: 12 },
    ])
  })

  it('updates a drawing by id without replacing unrelated drawings', () => {
    const { document } = createDocument()
    const first = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 12 },
      ],
    })
    const second = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'ray',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 9 },
        { timestamp: 1_000, price: 11 },
      ],
    })

    const updated = document.updateDrawing({
      ...first,
      style: { ...first.style, strokeWidth: 3 },
    })

    expect(updated?.style.strokeWidth).toBe(3)
    expect(document.listDrawings().map((drawing) => drawing.id)).toEqual([first.id, second.id])
  })

  it('rejects invalid anchors before changing the document', () => {
    const { document } = createDocument()

    expect(() =>
      document.createDrawing({
        style: CREATE_DRAWING_STYLE,
        kind: 'trend-line',
        paneId: 'main',
        anchors: [{ timestamp: 1_000, price: 10 }],
      }),
    ).toThrow('requires exactly 2 anchors')
    expect(() =>
      document.createDrawing({
        style: CREATE_DRAWING_STYLE,
        kind: 'trend-line',
        paneId: 'main',
        anchors: [
          { timestamp: 1_000, price: 10 },
          { timestamp: Number.NaN, price: 12 },
        ],
      }),
    ).toThrow('timestamp must be a finite number')
    expect(() =>
      document.createDrawing({
        style: CREATE_DRAWING_STYLE,
        kind: 'trend-line',
        paneId: 'main',
        anchors: [
          { timestamp: 1_000, price: Number.NaN },
          { timestamp: 1_000, price: 12 },
        ],
      }),
    ).toThrow('price must be a finite number')
    expect(document.listDrawings()).toEqual([])
  })

  it('rejects drawing creation for an unknown pane', () => {
    const { document } = createDocument()

    expect(() =>
      document.createDrawing({
        style: CREATE_DRAWING_STYLE,
        kind: 'horizontal-line',
        paneId: 'unknown',
        anchors: [{ timestamp: 1_000, price: 10 }],
      }),
    ).toThrow("Unknown drawing pane 'unknown'.")
  })

  it('removes selected drawings atomically', () => {
    const { state, document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ timestamp: 1_000, price: 10 }],
    })
    state.actions.setSelectedDrawingIds([drawing.id])

    expect(document.removeDrawing(drawing.id)).toBe(true)
    expect(document.listDrawings()).toEqual([])
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([])
  })

  it('commits multiple drag updates atomically', () => {
    const { document } = createDocument()
    const first = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 10 },
        { timestamp: 1_000, price: 12 },
      ],
    })
    const second = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'trend-line',
      paneId: 'main',
      anchors: [
        { timestamp: 1_000, price: 20 },
        { timestamp: 1_000, price: 22 },
      ],
    })
    const before = document.listDrawings()

    expect(
      document.commitDrawingDrags([
        { id: first.id, anchors: first.anchors.map((anchor) => withPrice(anchor, 11)) },
        { id: second.id, anchors: [withPrice(second.anchors[0]!, 21)] },
      ]),
    ).toEqual([])
    expect(document.listDrawings()).toEqual(before)

    expect(
      document
        .commitDrawingDrags([
          { id: first.id, anchors: first.anchors.map((anchor) => withPrice(anchor, 11)) },
          { id: second.id, anchors: second.anchors.map((anchor) => withPrice(anchor, 21)) },
        ])
        .map((drawing) => drawing.id),
    ).toEqual([first.id, second.id])
    expect(document.getDrawing(first.id)?.anchors[0]?.price).toBe(11)
    expect(document.getDrawing(second.id)?.anchors[0]?.price).toBe(21)
  })

  it('updates a batch only when every requested style field is shared', () => {
    const { document } = createDocument()
    document.replaceDrawings([
      {
        id: 'a',
        kind: 'horizontal-line',
        paneId: 'main',
        visible: true,
        anchors: [],
        params: {},
        style: { stroke: '#2962ff', strokeWidth: 1 },
      },
      {
        id: 'b',
        kind: 'horizontal-line',
        paneId: 'main',
        visible: true,
        anchors: [],
        params: {},
        style: { stroke: '#f00' },
      },
    ])

    const paths = document.readSettings(['a', 'b']).schema.fields.map((field) => field.path)
    expect(paths).toContain('style.stroke')
    expect(document.applySettings(['a', 'b'], { 'style.strokeWidth': 3 })).toHaveLength(2)
    expect(document.listDrawings().map((drawing) => drawing.style.strokeWidth)).toEqual([3, 3])

    expect(document.applySettings(['a', 'b'], { 'style.stroke': '#0f0' })).toHaveLength(2)
    expect(document.listDrawings().map((drawing) => drawing.style.stroke)).toEqual([
      '#00ff00',
      '#00ff00',
    ])
  })

  it('treats fill as batch-modifiable only for all-channel selections', () => {
    const { document } = createDocument()
    document.replaceDrawings([
      {
        id: 'rect',
        kind: 'rectangle',
        paneId: 'main',
        visible: true,
        anchors: [],
        params: {},
        style: { stroke: '#2962ff', strokeWidth: 1, fill: '#2962ff1a' },
      },
      {
        id: 'line',
        kind: 'trend-line',
        paneId: 'main',
        visible: true,
        anchors: [],
        params: {},
        style: { stroke: '#f00', strokeWidth: 1 },
      },
      {
        id: 'channel',
        kind: 'parallel-channel',
        paneId: 'main',
        visible: true,
        anchors: [],
        params: {},
        style: { stroke: '#0f0', strokeWidth: 1, fill: '#0f0a' },
      },
    ])

    // 两种支持填充的图元共享 fill 字段。
    expect(document.applySettings(['rect', 'channel'], { 'style.fill': '#ff0' })).toHaveLength(2)
    expect(document.listDrawings().map((drawing) => drawing.style.fill)).toEqual([
      '#ffff00',
      undefined,
      '#ffff00',
    ])

    // 通道类与线类混合集合：线类没有 fill 声明，整批拒绝。
    expect(() => document.applySettings(['rect', 'line'], { 'style.fill': '#fff' })).toThrow()
  })

  it('applies the handle constraints to point settings and respects the movement lock', () => {
    const { document, state } = createDocument()
    const drawing = document.createDrawing({
      kind: 'position',
      paneId: 'main',
      style: CREATE_DRAWING_STYLE,
      anchors: [
        { timestamp: 1000, price: 100 },
        { timestamp: 2000, price: 120 },
      ],
    })
    const anchors = drawing.anchors.map((anchor, index) =>
      index === 2 ? { ...anchor, price: 80 } : anchor,
    )
    const [edited] = document.applySettings([drawing.id], { anchors })
    expect(edited?.anchors.map((anchor) => anchor.price)).toEqual([100, 110, 80])
    state.actions.setGlobalDrawingLock(true)
    expect(document.applySettings([drawing.id], { anchors: drawing.anchors })).toEqual([])
    expect(document.getDrawing(drawing.id)?.anchors).toEqual(edited?.anchors)
  })

  it('removes a batch and clears every removed id from the selection', () => {
    const { state, document } = createDocument()
    const first = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
    })
    const second = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 11 }],
    })
    state.actions.setSelectedDrawingIds([first.id, second.id])

    expect(document.removeBatch([first.id, second.id])).toBe(true)
    expect(document.listDrawings()).toEqual([])
    expect(state.readonly.selectedDrawingIds.peek()).toEqual([])
  })

  it('commits resolved drag anchors without converting them through the external input model', () => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
    })
    const anchors = [withPrice(drawing.anchors[0]!, 11)]

    expect(document.commitDrawingDrag(drawing.id, anchors)?.anchors).toEqual(anchors)
  })

  it('locks only anchor changes, drag and removal while keeping every other edit writable', () => {
    const { document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
    })
    document.updateDrawingFromInput(drawing.id, { locked: true })

    // 样式/显隐/解锁均照常写入。
    expect(
      document.updateDrawingFromInput(drawing.id, { style: { stroke: '#f00' } }),
    ).not.toBeNull()
    expect(document.applySettings([drawing.id], { visible: false })[0]?.visible).toBe(false)

    // 锚点未变时全量快照可写（标签编辑走该路径），锚点一变即拒绝。
    const current = document.getDrawing(drawing.id)!
    expect(
      document.updateDrawing({ ...current, style: { ...current.style, strokeWidth: 2 } }),
    ).not.toBeNull()
    expect(
      document.updateDrawing({
        ...current,
        anchors: [withPrice(current.anchors[0]!, 11)],
      }),
    ).toBeNull()
    expect(document.updateDrawingFromInput(drawing.id, { anchors: [{ price: 11 }] })).toBeNull()

    // 拖动与删除仍然被冻结。
    expect(document.commitDrawingDrag(drawing.id, [withPrice(current.anchors[0]!, 11)])).toBeNull()
    expect(document.removeDrawing(drawing.id)).toBe(false)

    expect(document.applySettings([drawing.id], { locked: false })).toHaveLength(1)
    expect(document.getDrawing(drawing.id)?.locked).toBe(false)
  })

  it('updates locked targets together with the rest in a batch', () => {
    const { document } = createDocument()
    const locked = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
    })
    const free = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 11 }],
    })
    document.applySettings([locked.id], { locked: true })

    expect(document.applySettings([locked.id, free.id], { 'style.stroke': '#f00' })).toHaveLength(2)
    expect(document.getDrawing(locked.id)?.style.stroke).toBe('#ff0000')
    expect(document.getDrawing(free.id)?.style.stroke).toBe('#ff0000')
  })

  it('global lock freezes movement without touching each drawing own locked or blocking removal', () => {
    const { state, document } = createDocument()
    const drawing = document.createDrawing({
      style: CREATE_DRAWING_STYLE,
      kind: 'horizontal-line',
      paneId: 'main',
      anchors: [{ price: 10 }],
    })

    state.actions.setGlobalDrawingLock(true)

    // 样式/显隐与锚点未变的全量快照照常可写。
    const current = document.getDrawing(drawing.id)!
    expect(
      document.updateDrawingFromInput(drawing.id, { style: { stroke: '#f00' } }),
    ).not.toBeNull()
    expect(document.applySettings([drawing.id], { visible: false })[0]?.visible).toBe(false)
    expect(
      document.updateDrawing({ ...current, style: { ...current.style, strokeWidth: 2 } }),
    ).not.toBeNull()

    // 移动被冻结：锚点更新与拖拽提交均拒绝。
    expect(document.updateDrawingFromInput(drawing.id, { anchors: [{ price: 11 }] })).toBeNull()
    expect(
      document.updateDrawing({
        ...current,
        anchors: [withPrice(current.anchors[0]!, 11)],
      }),
    ).toBeNull()
    expect(document.commitDrawingDrag(drawing.id, [withPrice(current.anchors[0]!, 11)])).toBeNull()

    // 全局锁不改写图元自身 locked，也不阻止删除。
    expect(document.getDrawing(drawing.id)?.locked).toBeUndefined()
    expect(document.removeDrawing(drawing.id)).toBe(true)
  })

  it('does not persist session preview objects through document replacement', () => {
    const { document } = createDocument()

    document.replaceDrawings([
      {
        id: PREVIEW_ID,
        kind: 'trend-line',
        paneId: 'main',
        visible: true,
        anchors: [],
        params: {},
        style: { stroke: '#2962ff' },
      },
    ])

    expect(document.listDrawings()).toEqual([])
  })
})
