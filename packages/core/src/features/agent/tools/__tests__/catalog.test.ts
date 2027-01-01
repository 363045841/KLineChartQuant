/**
 * 工具目录契约测试。
 *
 * 目录是纯数据：断言工具名、读写分组、必填字段校验与领域调用，不需要图表实例。
 */

import { compile } from '@earendil-works/pi-schema'
import { describe, expect, it, vi } from 'vitest'
import {
  AGENT_DRAWING_KINDS,
  drawingInputAxes,
  getDrawingInputAnchorCount,
} from '@/engine/drawing/index.js'
import type {
  BarsQueryInput,
  ChartAgentComparisonCommands,
  ChartAgentComparisonView,
  ChartAgentDrawingCommands,
  ChartAgentDrawingCreateInput,
  ChartAgentDrawingPatch,
  ChartAgentDrawingView,
  ChartAgentIndicatorCommands,
  ChartAgentIndicatorDefinition,
  ChartAgentMarketQueries,
  ChartAgentToolDeps,
  InstrumentLookupInput,
  InstrumentRef,
  TimeShareQueryInput,
} from '../../types.js'
import { CHART_TOOL_METADATA, createChartToolCatalog } from '../impl/catalog.js'
import type { ChartToolDefinition } from '../types.js'

/** 测试用指标定义：两个数值输入，覆盖部分传入与完整替换两种语义。 */
const MA_DEFINITION: ChartAgentIndicatorDefinition = {
  indicator: 'MA',
  inputs: [
    { path: 'period1', label: '周期 1', kind: 'number', default: 5, min: 1 },
    { path: 'period2', label: '周期 2', kind: 'number', default: 10, min: 1 },
  ],
}

/** 构造一个可断言的指标视图。 */
function view(
  indicator: string,
  inputs: Record<string, unknown> = {},
  row = 0,
  order = 1,
  name = indicator,
): {
  indicator: string
  name: string
  inputs: Record<string, unknown>
  placement: 'main' | 'sub'
  row: number
  order: number
} {
  return { indicator, name, inputs, placement: row === 0 ? 'main' : 'sub', row, order }
}

/** 记录调用的指标命令面替身。 */
function createIndicators(): ChartAgentIndicatorCommands & {
  readonly added: Array<[string, unknown, string | undefined]>
  readonly updates: Array<[unknown, unknown]>
  readonly moves: Array<[unknown, unknown]>
  readonly removals: unknown[]
  readonly seriesQueries: unknown[]
} {
  const added: Array<[string, unknown, string | undefined]> = []
  const updates: Array<[unknown, unknown]> = []
  const moves: Array<[unknown, unknown]> = []
  const removals: unknown[] = []
  const seriesQueries: unknown[] = []
  const maView = view('MA', { period1: 5, period2: 10 }, 0)
  const rsiView = view('RSI', { period: 14 }, 1)
  return {
    added,
    updates,
    moves,
    removals,
    seriesQueries,
    list: () => [maView, rsiView],
    read: (target) => (target.indicator === 'MA' ? maView : rsiView),
    add: (indicator, inputs, placement) => {
      added.push([indicator, inputs, placement])
      return view(indicator, { ...(inputs ?? {}) }, placement === 'sub' ? 1 : 0)
    },
    update: (target, inputs) => {
      updates.push([target, inputs])
      return view(target.indicator, { ...inputs }, target.row ?? 0, target.order ?? 1)
    },
    move: (target, row) => {
      moves.push([target, row])
      return view(target.indicator, {}, row)
    },
    remove: (target) => {
      removals.push(target)
      return view(target.indicator, {}, target.row ?? 0, target.order ?? 1)
    },
    resolveDefinition: async (indicator) => {
      if (indicator === 'MA' || indicator === 'ma') return MA_DEFINITION
      if (indicator === 'MACD') return { indicator: 'MACD', inputs: [] }
      return null
    },
    series: async (query) => {
      seriesQueries.push(query)
      return {
        series: {
          columns: [{ id: 'ma', label: 'MA', kind: 'line' }],
          rows: [[0, '2026-09-01', 1]],
        },
        objects: [],
        hlines: [],
      }
    },
  }
}

/** 记录调用的图元命令面替身；视图形状与真实命令面一致。 */
function createDrawings(): ChartAgentDrawingCommands & {
  readonly created: ChartAgentDrawingCreateInput[]
  readonly updated: Array<[string, ChartAgentDrawingPatch]>
  readonly removed: string[]
} {
  const created: ChartAgentDrawingCreateInput[] = []
  const updated: Array<[string, ChartAgentDrawingPatch]> = []
  const removed: string[] = []
  /** 构造与投影一致的工具视图。 */
  const view = (overrides: Partial<ChartAgentDrawingView> = {}): ChartAgentDrawingView => ({
    id: 'd-1',
    kind: 'horizontal-line',
    row: 0,
    anchors: [{ price: 10 }],
    style: { stroke: '#ef5350' },
    params: {},
    visible: true,
    visibleInCurrentPeriod: true,
    ...overrides,
  })
  return {
    created,
    updated,
    removed,
    list: () => ({ timezone: 'Asia/Shanghai', period: '5', drawings: [view()] }),
    create: (input) => {
      created.push(input)
      return view({ kind: input.kind, row: input.row, anchors: input.anchors })
    },
    update: (drawingId, patch) => {
      updated.push([drawingId, patch])
      return view({ id: drawingId })
    },
    remove: (drawingId) => {
      removed.push(drawingId)
      return view({ id: drawingId })
    },
  }
}

/** 记录调用的行情查询面替身；返回值形状与真实查询面一致。 */
function createMarket(): ChartAgentMarketQueries & {
  readonly lookupCalls: InstrumentLookupInput[]
  readonly barCalls: BarsQueryInput[]
  readonly timeShareCalls: TimeShareQueryInput[]
} {
  const lookupCalls: InstrumentLookupInput[] = []
  const barCalls: BarsQueryInput[] = []
  const timeShareCalls: TimeShareQueryInput[] = []
  return {
    lookupCalls,
    barCalls,
    timeShareCalls,
    listSources: (capability) =>
      capability === 'instrument' ? [{ id: 'tdx' }] : [{ id: 'tdx', description: 'A股日线' }],
    lookup: async (input) => {
      lookupCalls.push(input)
      return { content: 'instrument table', summary: 'Matched 1 instrument(s).' }
    },
    bars: async (input) => {
      barCalls.push(input)
      return { content: 'bars text', summary: 'Returned bars.' }
    },
    timeShare: async (input) => {
      timeShareCalls.push(input)
      return { content: 'timeshare text', summary: 'Returned time share.' }
    },
  }
}

/** 记录调用的对比命令面替身；视图与候选形状和真实命令面一致。 */
function createComparisons(): ChartAgentComparisonCommands & {
  readonly created: InstrumentRef[]
  readonly visibility: Array<[string, boolean]>
  readonly removed: string[]
  readonly controls: { ambiguous: boolean }
} {
  const created: InstrumentRef[] = []
  const visibility: Array<[string, boolean]> = []
  const removed: string[] = []
  const controls = { ambiguous: false }
  /** 构造与投影一致的工具视图。 */
  const view = (identity: string, visible = true): ChartAgentComparisonView => ({
    identity,
    symbol: '600519',
    name: '贵州茅台',
    exchange: 'SSE',
    source: 'tdx',
    instrumentType: 'stock',
    color: '#f59e0b',
    visible,
  })
  return {
    created,
    visibility,
    removed,
    controls,
    list: () => [view('instrument:tdx:600519')],
    create: async (input) => {
      created.push(input)
      return controls.ambiguous
        ? {
            status: 'ambiguous',
            candidates: [
              {
                symbol: input.symbol,
                name: '南玻A',
                exchange: 'SZSE',
                source: 'tdx',
                instrumentType: 'stock',
              },
              {
                symbol: input.symbol,
                name: '国债指数',
                exchange: 'CFFEX',
                source: 'tdx',
                instrumentType: 'index',
              },
            ],
          }
        : {
            status: 'added',
            comparison: view(`instrument:${input.source ?? 'auto'}:${input.symbol}`),
          }
    },
    setVisible: (identity, visible) => {
      visibility.push([identity, visible])
      return view(identity, visible)
    },
    remove: (identity) => {
      removed.push(identity)
      return view(identity)
    },
  }
}

/** 组装测试依赖；返回具体替身类型，断言不靠类型断言。 */
function createDeps(): {
  indicators: ReturnType<typeof createIndicators>
  drawings: ReturnType<typeof createDrawings>
  comparisons: ReturnType<typeof createComparisons>
  market: ReturnType<typeof createMarket>
  scripts: ChartAgentToolDeps['scripts']
} {
  return {
    indicators: createIndicators(),
    drawings: createDrawings(),
    comparisons: createComparisons(),
    market: createMarket(),
    scripts: {
      listReferenceTopics: () => [{ id: 'guide', title: '指标 API 指南', summary: '骨架与规则' }],
      readReference: (topic: string) => `# reference:${topic}`,
      list: async () => [{ id: 'script_1', name: 'OC Average' }],
      listFolders: async () => [{ path: '策略' }],
      read: async (scriptId: string) => ({ id: scriptId, name: 'OC Average', source: '' }),
      create: async () => ({ id: 'script_2', name: 'New Script' }),
      update: async (scriptId: string) => ({ id: scriptId, name: 'OC Average' }),
      remove: async (scriptId: string) => ({ id: scriptId, name: 'OC Average' }),
    },
  }
}

/** 取指定工具；名称错误时直接失败，避免隐式 undefined。 */
function toolOf(catalog: readonly ChartToolDefinition[], name: string): ChartToolDefinition {
  const tool = catalog.find((item) => item.name === name)
  if (!tool) throw new Error(`missing tool ${name}`)
  return tool
}

/** 判断任意值是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 从工具 JSON 结果里取出歧义候选；形状不符直接失败，不做类型断言。 */
function readCandidates(content: string): ReadonlyArray<Record<string, unknown>> {
  const body: unknown = JSON.parse(content)
  if (!isRecord(body) || !Array.isArray(body.candidates))
    throw new Error('tool result has no candidates')
  return body.candidates.map((candidate) => {
    if (!isRecord(candidate)) throw new Error('candidate is not an object')
    return candidate
  })
}

describe('chart tool catalog', () => {
  it('静态清单与运行时目录一致', () => {
    const catalog = createChartToolCatalog(createDeps())
    expect(CHART_TOOL_METADATA.map((tool) => tool.name)).toEqual(catalog.map((tool) => tool.name))
  })

  it('指标列表返回名称、位置与当前输入', async () => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'indicators_list')
    const result = await tool.execute({}, context())
    expect(JSON.parse(result.content)).toEqual({
      indicators: [
        {
          indicator: 'MA',
          name: 'MA',
          inputs: { period1: 5, period2: 10 },
          placement: 'main',
          row: 0,
          order: 1,
        },
        {
          indicator: 'RSI',
          name: 'RSI',
          inputs: { period: 14 },
          placement: 'sub',
          row: 1,
          order: 1,
        },
      ],
    })
  })

  it.each([
    {
      name: '新增缺省输入交给定义默认值',
      input: { action: 'add', indicator: 'MA' },
      expectedCall: ['MA', {}, undefined],
      expectedView: {
        indicator: 'MA',
        name: 'MA',
        inputs: {},
        placement: 'main',
        row: 0,
        order: 1,
      },
    },
    {
      name: '新增把别名收敛到规范名称并透传输入与落点',
      input: { action: 'add', indicator: 'ma', inputs: { period1: 8 }, placement: 'sub' },
      expectedCall: ['MA', { period1: 8 }, 'sub'],
      expectedView: {
        indicator: 'MA',
        name: 'MA',
        inputs: { period1: 8 },
        placement: 'sub',
        row: 1,
        order: 1,
      },
    },
  ])('$name', async ({ input, expectedCall, expectedView }) => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'indicators_write')
    const result = await tool.execute(input, context())
    expect(deps.indicators.added).toEqual([expectedCall])
    expect(JSON.parse(result.content)).toEqual({ indicator: expectedView })
  })

  it.each([
    {
      name: '缺少 indicator',
      input: { action: 'add' },
      pattern: /action=add requires indicator/,
    },
    {
      name: '未知名称',
      input: { action: 'add', indicator: 'missing' },
      pattern:
        /Unknown indicator 'missing'.*This chart currently has: MA \('MA'\) at row 0 order 1; RSI \('RSI'\) at row 1 order 1/,
    },
    {
      name: '未知输入列出合法键',
      input: { action: 'add', indicator: 'MA', inputs: { period: 8 } },
      pattern: /unknown input 'period'.*Allowed inputs: period1/,
    },
    {
      name: '输入类型错误',
      input: { action: 'add', indicator: 'MA', inputs: { period1: 'abc' } },
      pattern: /'period1' must be number/,
    },
    {
      name: '输入超出范围',
      input: { action: 'add', indicator: 'MA', inputs: { period1: 0 } },
      pattern: /'period1' must be number, min 1/,
    },
    {
      name: '拒绝当前 action 不接受的字段',
      input: { action: 'add', indicator: 'MA', targetRow: 1 },
      pattern: /action=add does not accept targetRow. Allowed fields: indicator, inputs, placement/,
    },
  ])('新增拒绝：$name', async ({ input, pattern }) => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'indicators_write')
    await expect(tool.execute(input, context())).rejects.toThrow(pattern)
  })

  it('更新按 target 定位并整体替换输入', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'indicators_write')
    const result = await tool.execute(
      {
        action: 'update',
        target: { indicator: 'MA', row: 0 },
        inputs: { period1: 8, period2: 20 },
      },
      context(),
    )
    expect(deps.indicators.updates).toEqual([
      [
        { indicator: 'MA', row: 0 },
        { period1: 8, period2: 20 },
      ],
    ])
    expect(JSON.parse(result.content)).toEqual({
      indicator: {
        indicator: 'MA',
        name: 'MA',
        inputs: { period1: 8, period2: 20 },
        placement: 'main',
        row: 0,
        order: 1,
      },
    })
  })

  it.each([
    {
      name: '缺少 target 与 inputs',
      input: { action: 'update' },
      pattern: /action=update requires target, inputs/,
    },
    {
      name: '输入不完整时带回当前输入',
      input: { action: 'update', target: { indicator: 'MA' }, inputs: { period1: 8 } },
      pattern: /missing input 'period2'.*Current inputs.*period1/,
    },
    {
      name: '拒绝 definitionId',
      input: { action: 'update', target: { indicator: 'MA' }, definitionId: 'MACD' },
      pattern: /action=update does not accept definitionId/,
    },
  ])('更新拒绝：$name', async ({ input, pattern }) => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'indicators_write')
    await expect(tool.execute(input, context())).rejects.toThrow(pattern)
  })

  it('移动返回移动后的位置', async () => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'indicators_write')
    const result = await tool.execute(
      { action: 'move', target: { indicator: 'RSI', row: 1 }, targetRow: 0 },
      context(),
    )
    expect(JSON.parse(result.content)).toEqual({
      indicator: {
        indicator: 'RSI',
        name: 'RSI',
        inputs: {},
        placement: 'main',
        row: 0,
        order: 1,
      },
    })
  })

  it('删除返回被删位置', async () => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'indicators_write')
    const result = await tool.execute(
      { action: 'remove', target: { indicator: 'MA', row: 0 } },
      context(),
    )
    expect(JSON.parse(result.content)).toEqual({
      indicator: {
        indicator: 'MA',
        name: 'MA',
        inputs: {},
        placement: 'main',
        row: 0,
        order: 1,
      },
    })
  })

  it('指标序列按输入与时间窗读取，返回列、行与截断信息', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'indicator_series_query')
    const result = await tool.execute(
      { indicator: 'MA', inputs: { period1: 8 }, from: '2026-09-01', limit: 30 },
      context(),
    )
    expect(deps.indicators.seriesQueries).toEqual([
      { indicator: 'MA', inputs: { period1: 8 }, from: '2026-09-01', limit: 30 },
    ])
    expect(JSON.parse(result.content)).toEqual({
      series: {
        columns: [{ id: 'ma', label: 'MA', kind: 'line' }],
        rows: [[0, '2026-09-01', 1]],
      },
      objects: [],
      hlines: [],
    })
    expect(result.summary).toContain('Returned 1 row(s) for MA')
  })

  it('拒绝不支持的 action', async () => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'indicators_write')
    await expect(tool.execute({ action: 'unknown' }, context())).rejects.toThrow(
      /Unsupported action 'unknown'/,
    )
  })

  it('图元列表返回工具信封：身份是 id，落点是显示行', async () => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'drawings_list')
    const result = await tool.execute({}, context())
    expect(JSON.parse(result.content)).toEqual({
      timezone: 'Asia/Shanghai',
      period: '5',
      drawings: [
        {
          id: 'd-1',
          kind: 'horizontal-line',
          row: 0,
          anchors: [{ price: 10 }],
          style: { stroke: '#ef5350' },
          params: {},
          visible: true,
          visibleInCurrentPeriod: true,
        },
      ],
    })
  })

  it.each([
    {
      name: '缺少必填字段',
      input: { action: 'create' },
      pattern: /action=create requires row, kind, anchors, style/,
    },
    {
      name: '缺少描边色',
      input: {
        action: 'create',
        row: 0,
        kind: 'horizontal-line',
        anchors: [{ price: 10 }],
        style: {},
      },
      pattern: /style\.stroke/,
    },
    {
      name: '拒绝错放的 drawingId',
      input: {
        action: 'create',
        row: 0,
        kind: 'horizontal-line',
        anchors: [{ price: 10 }],
        style: { stroke: '#ef5350' },
        drawingId: 'd-1',
      },
      pattern: /action=create does not accept drawingId/,
    },
  ])('图元创建拒绝：$name', async ({ input, pattern }) => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'drawings_write')
    await expect(tool.execute(input, context())).rejects.toThrow(pattern)
  })

  it('图元创建把显示行与锚点原样交给命令面，并返回完整快照', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'drawings_write')
    const anchors = [
      { time: '2026-11-17T09:30:00+08:00', price: 12.3 },
      { time: '2026-11-18T09:30:00+08:00', price: 13.1 },
    ]
    const result = await tool.execute(
      { action: 'create', row: 1, kind: 'trend-line', anchors, style: { stroke: '#ef5350' } },
      context(),
    )
    expect(deps.drawings.created).toEqual([
      { row: 1, kind: 'trend-line', anchors, style: { stroke: '#ef5350' } },
    ])
    expect(JSON.parse(result.content)).toMatchObject({
      drawing: { id: 'd-1', kind: 'trend-line', row: 1, anchors },
    })
  })

  it.each([
    {
      name: '缺少任何可写属性',
      input: { action: 'update', drawingId: 'd-1' },
      pattern: /at least one of style, params, labels/,
    },
    {
      name: '拒绝几何字段 anchors',
      input: { action: 'update', drawingId: 'd-1', anchors: [] },
      pattern: /action=update does not accept anchors/,
    },
    {
      name: '拒绝 kind',
      input: { action: 'update', drawingId: 'd-1', kind: 'ray' },
      pattern: /action=update does not accept kind/,
    },
  ])('图元更新拒绝：$name', async ({ input, pattern }) => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'drawings_write')
    await expect(tool.execute(input, context())).rejects.toThrow(pattern)
  })

  it('图元更新只提交属性，并返回新快照', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'drawings_write')
    const result = await tool.execute(
      { action: 'update', drawingId: 'd-1', visible: false },
      context(),
    )
    expect(deps.drawings.updated).toEqual([['d-1', { visible: false }]])
    expect(JSON.parse(result.content)).toMatchObject({ drawing: { id: 'd-1' } })
  })

  it('图元删除返回被删快照', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'drawings_write')
    const result = await tool.execute({ action: 'delete', drawingId: 'd-1' }, context())
    expect(deps.drawings.removed).toEqual(['d-1'])
    expect(JSON.parse(result.content)).toMatchObject({ drawing: { id: 'd-1' } })
  })

  it('锚点契约在描述里由种类声明生成', () => {
    const text = toolOf(createChartToolCatalog(createDeps()), 'drawings_write').description
    const oneAnchorTimeOnly = AGENT_DRAWING_KINDS.filter((kind) => {
      const axes = drawingInputAxes(kind)[0]
      return getDrawingInputAnchorCount(kind) === 1 && axes?.time && !axes.price
    })
    expect(text).toContain(`${oneAnchorTimeOnly.join(', ')}: 1 anchor with time only`)
    const oneAnchorPriceOnly = AGENT_DRAWING_KINDS.filter((kind) => {
      const axes = drawingInputAxes(kind)[0]
      return getDrawingInputAnchorCount(kind) === 1 && !axes?.time && axes.price
    })
    expect(text).toContain(`${oneAnchorPriceOnly.join(', ')}: 1 anchor with price only`)
    const oneAnchorTimeAndPrice = AGENT_DRAWING_KINDS.filter((kind) => {
      const axes = drawingInputAxes(kind)[0]
      return getDrawingInputAnchorCount(kind) === 1 && axes?.time && axes.price
    })
    expect(text).toContain(`${oneAnchorTimeAndPrice.join(', ')}: 1 anchor with time and price`)
    const threeAnchorKinds = AGENT_DRAWING_KINDS.filter((kind) => {
      const axes = drawingInputAxes(kind)
      return axes.length === 3 && axes.every((entry) => entry.time && entry.price)
    })
    expect(text).toContain(`${threeAnchorKinds.join(', ')}: 3 anchors with time and price`)
    expect(text).toContain('Text content kinds:')
    expect(text).toContain('label (no label targets)')
  })

  it.each([
    {
      name: '命名目标',
      labels: { inside: { text: '箱体', position: 'center' } },
      valid: true,
    },
    {
      name: '带上下侧的标签',
      labels: { top: { text: '边', position: 'start', side: 'above' } },
      valid: true,
    },
    { name: '不给标签', labels: undefined, valid: true },
    {
      name: '目标名交给领域校验，schema 不硬编码按种类的目标表',
      labels: { body: { text: '外部目标', position: 'center' } },
      valid: true,
    },
    {
      name: '非法标签形状',
      labels: { inside: {} },
      valid: false,
    },
    {
      name: '旧数字键值形状',
      labels: { line: { '1': { text: '旧标签', position: 'start' } } },
      valid: false,
    },
  ])('图元标签契约：$name', ({ labels, valid }) => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'drawings_write')
    const input = {
      action: 'create',
      row: 0,
      kind: 'rectangle',
      anchors: [
        { time: '2026-11-18T09:31:00+08:00', price: 10 },
        { time: '2026-11-18T09:31:00+08:00', price: 12 },
      ],
      ...(labels === undefined ? {} : { labels }),
    }

    expect(compile(tool.parameters).check(input)).toBe(valid)
  })

  it('图元文字在创建和更新时原样交给命令面', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'drawings_write')
    await tool.execute(
      {
        action: 'create',
        row: 0,
        kind: 'label',
        anchors: [{ time: '2026-11-18T09:31:00+08:00', price: 10 }],
        style: { stroke: '#ef5350' },
        text: { value: '压力位', align: 'right' },
      },
      context(),
    )
    expect(deps.drawings.created[0]?.text).toEqual({ value: '压力位', align: 'right' })

    await tool.execute(
      {
        action: 'update',
        drawingId: 'd-1',
        text: { value: '支撑位' },
        labels: { top: { text: '边', position: 'start' } },
      },
      context(),
    )
    expect(deps.drawings.updated[0]).toEqual([
      'd-1',
      {
        text: { value: '支撑位' },
        labels: { top: { text: '边', position: 'start' } },
      },
    ])
  })

  it('只给 inside 目标时把标签原样交给命令面', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'drawings_write')
    const labels = { inside: { text: '箱体', position: 'center' as const } }
    await tool.execute(
      {
        action: 'create',
        row: 0,
        kind: 'rectangle',
        anchors: [
          { time: '2026-11-18T09:31:00+08:00', price: 10 },
          { time: '2026-11-18T09:31:00+08:00', price: 12 },
        ],
        style: { stroke: '#4A90D9' },
        labels,
      },
      context(),
    )

    expect(deps.drawings.created[0]?.labels).toEqual(labels)
  })

  it('对比列表只返回投影字段，并带上可见性', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'comparisons_list')
    const result = await tool.execute({}, context())
    expect(JSON.parse(result.content)).toEqual({
      comparisons: [
        {
          identity: 'instrument:tdx:600519',
          symbol: '600519',
          name: '贵州茅台',
          exchange: 'SSE',
          source: 'tdx',
          instrumentType: 'stock',
          color: '#f59e0b',
          visible: true,
        },
      ],
    })
  })

  it('对比创建只传路由字段，并返回新快照', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'comparisons_write')
    const result = await tool.execute(
      {
        action: 'create',
        symbol: '600519',
        exchange: 'SSE',
        source: 'tdx',
        instrumentType: 'stock',
      },
      context(),
    )
    expect(deps.comparisons.created).toEqual([
      { symbol: '600519', exchange: 'SSE', source: 'tdx', instrumentType: 'stock' },
    ])
    expect(JSON.parse(result.content)).toMatchObject({
      status: 'added',
      comparison: { identity: 'instrument:tdx:600519', source: 'tdx' },
    })
  })

  it('歧义候选的每个字段都能原样回传给 create', async () => {
    const deps = createDeps()
    deps.comparisons.controls.ambiguous = true
    const tool = toolOf(createChartToolCatalog(deps), 'comparisons_write')
    const result = await tool.execute({ action: 'create', symbol: '000012' }, context())
    expect(JSON.parse(result.content)).toMatchObject({ status: 'ambiguous' })
    const candidates = readCandidates(result.content)
    expect(candidates).toHaveLength(2)
    for (const candidate of candidates) {
      expect(candidate).not.toHaveProperty('id')
      const { name: _name, ...routing } = candidate
      expect(compile(tool.parameters).check({ action: 'create', ...routing })).toBe(true)
    }
  })

  it('对比显隐与删除都只用 identity', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'comparisons_write')
    const hidden = await tool.execute(
      { action: 'update', identity: 'comparison-1', visible: false },
      context(),
    )
    const removed = await tool.execute({ action: 'remove', identity: 'comparison-1' }, context())
    expect(deps.comparisons.visibility).toEqual([['comparison-1', false]])
    expect(deps.comparisons.removed).toEqual(['comparison-1'])
    expect(JSON.parse(hidden.content)).toMatchObject({ comparison: { visible: false } })
    expect(JSON.parse(removed.content)).toMatchObject({ comparison: { identity: 'comparison-1' } })
  })

  it.each([
    {
      name: 'create 拒绝 identity',
      input: { action: 'create', symbol: '600519', identity: 'comparison-1' },
      pattern: /does not accept identity/,
    },
    {
      name: 'update 拒绝 symbol',
      input: { action: 'update', identity: 'comparison-1', visible: true, symbol: '600519' },
      pattern: /does not accept symbol/,
    },
    {
      name: 'remove 拒绝 visible',
      input: { action: 'remove', identity: 'comparison-1', visible: true },
      pattern: /does not accept visible/,
    },
    {
      name: 'update 缺 visible',
      input: { action: 'update', identity: 'comparison-1' },
      pattern: /requires visible/,
    },
    {
      name: 'remove 缺 identity',
      input: { action: 'remove' },
      pattern: /requires identity/,
    },
    {
      name: 'create 拒绝周期与复权',
      input: { action: 'create', symbol: '600519', period: 'D', adjust: 'qfq' },
      pattern: /does not accept period, adjust/,
    },
  ])('对比写入拒绝：$name', async ({ input, pattern }) => {
    const tool = toolOf(createChartToolCatalog(createDeps()), 'comparisons_write')
    await expect(tool.execute(input, context())).rejects.toThrow(pattern)
  })

  it('行情查询接受与 instruments_query 同构的路由字段', async () => {
    const deps = createDeps()
    const catalog = createChartToolCatalog(deps)
    await toolOf(catalog, 'market_bars_query').execute(
      { symbol: '600519', exchange: 'SSE', source: 'tdx', instrumentType: 'stock' },
      context(),
    )
    await toolOf(catalog, 'market_timeshare_query').execute(
      { symbol: '600519', exchange: 'SSE', instrumentType: 'stock' },
      context(),
    )
    expect(deps.market.barCalls[0]).toMatchObject({
      exchange: 'SSE',
      source: 'tdx',
      instrumentType: 'stock',
    })
    expect(deps.market.timeShareCalls[0]).toMatchObject({
      exchange: 'SSE',
      instrumentType: 'stock',
    })
  })

  it('分时查询用 days 表达单日与多日，缺省为 1', async () => {
    const deps = createDeps()
    const tool = toolOf(createChartToolCatalog(deps), 'market_timeshare_query')
    await tool.execute({ symbol: 'BTCUSDT', tradingDate: '2026-09-01' }, context())
    await tool.execute({ symbol: 'BTCUSDT', tradingDate: '2026-09-01', days: 5 }, context())
    expect(deps.market.timeShareCalls.map((c) => c.days)).toEqual([1, 5])
  })

  it('查询工具在描述中声明当前可用的数据源', () => {
    const catalog = createChartToolCatalog(createDeps())
    for (const name of ['instruments_query', 'market_bars_query', 'market_timeshare_query']) {
      expect(toolOf(catalog, name).description).toContain('Available sources: tdx')
    }
  })

  it.each([
    {
      name: 'K 线省略周期、复权与根数',
      tool: 'market_bars_query',
      input: { symbol: '600519' },
      expected: { period: 'D', adjustment: 'none', limit: 200 },
    },
    {
      name: 'K 线显式区间不被改写',
      tool: 'market_bars_query',
      input: { symbol: '600519', from: '2026-08-01', to: '2026-10-31', limit: 60 },
      expected: { from: '2026-08-01', to: '2026-10-31', limit: 60 },
    },
    {
      name: '分时省略日期',
      tool: 'market_timeshare_query',
      input: { symbol: '600519' },
      expected: { days: 1 },
    },
  ])('$name', async ({ tool: name, input, expected }) => {
    const deps = createDeps()
    await toolOf(createChartToolCatalog(deps), name).execute(input, context())
    const { market } = deps
    const calls = name === 'market_bars_query' ? market.barCalls : market.timeShareCalls
    expect(calls.at(-1)).toMatchObject(expected)
  })

  it('查询结果同时提供文本与可读摘要', async () => {
    const deps = createDeps()
    const result = await toolOf(createChartToolCatalog(deps), 'market_bars_query').execute(
      { symbol: '600519' },
      context(),
    )
    expect(result).toEqual({ content: 'bars text', summary: 'Returned bars.' })
  })
})

/** 工具执行上下文；目录实现不使用取消信号之外的字段。 */
function context() {
  return { signal: new AbortController().signal, progress: vi.fn() }
}
