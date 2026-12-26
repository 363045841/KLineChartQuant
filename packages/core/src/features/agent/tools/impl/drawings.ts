/**
 * 图元工具：窗格用显示行寻址，图元用系统分配的 id 引用，时间用 RFC 3339。
 *
 * 字段与校验以领域图元模型和形状声明为唯一来源：工具只声明协议形状与分发动作，
 * 参数、标签、文字与周期可见性都在领域边界统一校验，不在工具层维护第二套规则。
 */

import {
  LABEL_POSITION_VALUES,
  LABEL_SIDE_VALUES,
  TEXT_ALIGN_VALUES,
  TEXT_VERTICAL_ALIGN_VALUES,
  TIMEFRAME_MODE_VALUES,
} from '@363045841yyt/klinechart-plot-contracts'
import { type Static, Type } from 'typebox'

import {
  AGENT_DRAWING_KINDS,
  allStyleFields,
  type DrawingStyle,
  drawingLabelTargets,
  getDrawingInputAnchorCount,
  requireDrawingType,
} from '../../../../engine/drawing/index.js'
import { ToolInputValidationError } from '../../../../foundation/agent/index.js'
import { AGENT_DRAWING_COLOR_VALUES } from '../../../../foundation/tokens/agentDrawingColors.js'
import { describeDrawingAnchorContract } from '../../impl/drawingAnchorContract.js'
import type { ChartAgentDrawingCommands } from '../../types.js'
import type { ChartToolDefinition, ChartToolMetadata } from '../types.js'
import { jsonResult, rejectUnusedFields, requireFields } from './helpers.js'

const DrawingKind = Type.Enum([...AGENT_DRAWING_KINDS])
const DrawingColor = Type.Enum(AGENT_DRAWING_COLOR_VALUES)

/** 契约里的锚点上限由形状注册表派生，新增多锚点工具不需要再改这里。 */
const MAX_DRAWING_ANCHORS = Math.max(
  ...AGENT_DRAWING_KINDS.map((kind) => getDrawingInputAnchorCount(kind)),
)

/** RFC 3339 带偏移量；日线及以上允许只给交易日。 */
const ANCHOR_TIME_PATTERN = '^\\d{4}-\\d{2}-\\d{2}(T\\d{2}:\\d{2}(:\\d{2})?(Z|[+-]\\d{2}:\\d{2}))?$'

const DrawingAnchor = Type.Object(
  {
    time: Type.Optional(
      Type.String({
        pattern: ANCHOR_TIME_PATTERN,
        description:
          'RFC 3339 with an offset in the chart timezone, exactly as drawings_list returns it. Daily and higher periods also accept a bare date.',
      }),
    ),
    price: Type.Optional(Type.Number({ description: 'Price coordinate of this anchor.' })),
  },
  { additionalProperties: false },
)

/** 由样式目录生成 Agent 可写字段；不再手写第二份范围与枚举。 */
const DrawingStyleFields = Type.Object(
  Object.fromEntries([
    ...allStyleFields().map((field) => {
      const schema =
        field.kind === 'color'
          ? DrawingColor
          : field.kind === 'number'
            ? Type.Number({ minimum: field.min, maximum: field.max })
            : field.kind === 'boolean'
              ? Type.Boolean()
              : Type.Union(field.options.map((option) => Type.Literal(option.value)))
      return [field.path, schema]
    }),
    /** 脚本专用点半径；不是设置面板字段。 */
    ['pointRadius', Type.Number({ exclusiveMinimum: 0 })],
  ]),
  { additionalProperties: false },
)

const DrawingStyleSchema = Type.Partial(DrawingStyleFields)
const DrawingParams = Type.Record(Type.String(), Type.Unknown(), {
  description:
    'Kind-specific parameters; keys and values are validated against the shape declaration and unknown keys are rejected. drawings_list returns the current parameters.',
})

const DrawingLabel = Type.Object(
  {
    text: Type.String({ description: '标签文本。使用字面量 \\n 作为唯一换行控制码。' }),
    position: Type.Union(LABEL_POSITION_VALUES.map((value) => Type.Literal(value))),
    side: Type.Optional(Type.Union(LABEL_SIDE_VALUES.map((value) => Type.Literal(value)))),
  },
  { additionalProperties: false },
)

const DrawingLabels = Type.Record(Type.String(), Type.Union([DrawingLabel, Type.Null()]), {
  description:
    'Labels keyed by drawing target. Targets are validated against the drawing kind and its current params on write. On update, omitted targets keep their labels and null removes a label.',
})

const DrawingText = Type.Object(
  {
    value: Type.String({ description: '文字内容。使用字面量 \\n 作为唯一换行控制码。' }),
    align: Type.Optional(Type.Union(TEXT_ALIGN_VALUES.map((value) => Type.Literal(value)))),
    verticalAlign: Type.Optional(
      Type.Union(TEXT_VERTICAL_ALIGN_VALUES.map((value) => Type.Literal(value))),
    ),
    offsetY: Type.Optional(
      Type.Number({ description: '垂直像素偏移；正数向上。省略时沿用当前值或种类默认值。' }),
    ),
  },
  { additionalProperties: false },
)

const TimeframeVisibility = Type.Union([
  Type.Object({ mode: Type.Literal('all') }, { additionalProperties: false }),
  Type.Object(
    {
      mode: Type.Union(
        TIMEFRAME_MODE_VALUES.filter((value) => value !== 'all').map((value) =>
          Type.Literal(value),
        ),
      ),
      period: Type.String({
        minLength: 1,
        description: 'Reference period for a non-all rule, for example "D".',
      }),
    },
    { additionalProperties: false },
  ),
])

const DrawingsWriteParameters = Type.Object(
  {
    action: Type.Union([Type.Literal('create'), Type.Literal('update'), Type.Literal('delete')]),
    row: Type.Optional(
      Type.Integer({
        minimum: 0,
        description:
          'create only: display row from drawings_list, where 0 is the top row. The main chart can be at any row.',
      }),
    ),
    kind: Type.Optional(DrawingKind),
    anchors: Type.Optional(
      Type.Array(DrawingAnchor, {
        minItems: 1,
        maxItems: MAX_DRAWING_ANCHORS,
        description:
          'create only: the defining points, exactly as many as the kind declares. Each point carries the axes that kind uses.',
      }),
    ),
    style: Type.Optional(DrawingStyleSchema),
    params: Type.Optional(DrawingParams),
    labels: Type.Optional(DrawingLabels),
    text: Type.Optional(DrawingText),
    visible: Type.Optional(Type.Boolean()),
    locked: Type.Optional(Type.Boolean()),
    zIndex: Type.Optional(Type.Number({ description: '同一行内的绘制层级，越大越靠上。' })),
    timeframeVisibility: Type.Optional(TimeframeVisibility),
    drawingId: Type.Optional(
      Type.String({
        minLength: 1,
        description: 'update and delete: id returned by drawings_list.',
      }),
    ),
  },
  { additionalProperties: false },
)

/** 输入类型由 TypeBox schema 推导；样式字段动态由目录生成，TS 侧复用领域 DrawingStyle。 */
type DrawingsWriteInput = Omit<Static<typeof DrawingsWriteParameters>, 'style'> & {
  readonly style?: Partial<DrawingStyle>
}

/** 可选的图元通用字段；未提供的字段不进入 create/patch。 */
type OptionalDrawingFields = Pick<
  DrawingsWriteInput,
  'visible' | 'locked' | 'zIndex' | 'timeframeVisibility'
>

function optionalDrawingFields(args: DrawingsWriteInput): OptionalDrawingFields {
  return {
    ...(args.visible === undefined ? {} : { visible: args.visible }),
    ...(args.locked === undefined ? {} : { locked: args.locked }),
    ...(args.zIndex === undefined ? {} : { zIndex: args.zIndex }),
    ...(args.timeframeVisibility === undefined
      ? {}
      : { timeframeVisibility: args.timeframeVisibility }),
  }
}

/** 各 action 接受的字段；扁平 schema 无法表达，因此分发前显式拒绝多余字段。 */
const ALLOWED_FIELDS: Readonly<Record<DrawingsWriteInput['action'], ReadonlyArray<string>>> = {
  create: [
    'row',
    'kind',
    'anchors',
    'style',
    'params',
    'labels',
    'text',
    'visible',
    'locked',
    'zIndex',
    'timeframeVisibility',
  ],
  update: [
    'drawingId',
    'style',
    'params',
    'labels',
    'text',
    'visible',
    'locked',
    'zIndex',
    'timeframeVisibility',
  ],
  delete: ['drawingId'],
}

/** 由种类声明生成标签目标与文字能力说明，避免手写清单与形状漂移。 */
const LABEL_TARGET_SUMMARY = AGENT_DRAWING_KINDS.map((kind) => {
  const targets = drawingLabelTargets(kind)
  return `${kind} (${targets.length === 0 ? 'no label targets' : targets.join(', ')})`
}).join('; ')
const TEXT_CONTENT_KINDS = AGENT_DRAWING_KINDS.filter(
  (kind) => requireDrawingType(kind).textIsContent === true,
).join(', ')

/** 由种类声明生成锚点契约，描述与校验共用同一句。 */
export const DRAWINGS_LIST_METADATA: ChartToolMetadata = {
  name: 'drawings_list',
  label: 'List drawings',
  description:
    'List every drawing on the current symbol. Returns timezone, period and drawings. Each drawing exposes id, kind, row, anchors, style, params, labels, text, extend, visible, locked, zIndex, timeframeVisibility and visibleInCurrentPeriod; optional fields appear when set. ' +
    'row is the display row and identifies the pane; id is assigned by the chart. ' +
    'anchor time is RFC 3339 with an offset in the chart timezone and can be written back unchanged.',
  effect: 'read',
}

export const DRAWINGS_WRITE_METADATA: ChartToolMetadata = {
  name: 'drawings_write',
  label: 'Edit drawings',
  description:
    'Create, update or delete chart drawings. ' +
    'create: row from drawings_list, kind, anchors and style, plus optional params, labels, text, visible, locked, zIndex and timeframeVisibility; row is the display row, where 0 is the top and the main chart can be any row. ' +
    'update: drawingId plus any of style, params, labels, text, visible, locked, zIndex, timeframeVisibility; labels merge per target (omitted keep, null removes), text merges fields with the current or kind default; geometry changes by delete then create. ' +
    'delete: drawingId. ' +
    `Anchor shapes by kind: ${describeDrawingAnchorContract()}. ` +
    `Label targets by kind (default params): ${LABEL_TARGET_SUMMARY}. ` +
    'Label targets are validated against the selected kind and its params on write; kinds without targets reject labels. ' +
    'Fibonacci label targets use the zero-based level index, for example level:0 is the first configured level. ' +
    `Text content kinds: ${TEXT_CONTENT_KINDS}; text takes { value, align?, verticalAlign?, offsetY? } and drawings_list returns the current text. ` +
    'Times are RFC 3339 with an offset in the chart timezone, exactly as drawings_list returns them.',
  effect: 'write',
}

/** 列出当前标的的图元。 */
export function createDrawingsListTool(drawings: ChartAgentDrawingCommands): ChartToolDefinition {
  return {
    ...DRAWINGS_LIST_METADATA,
    parameters: Type.Object({}, { additionalProperties: false }),
    async execute() {
      const list = drawings.list()
      return jsonResult(list, `Returned ${list.drawings.length} drawings.`)
    },
  }
}

/** 图元写工具；每个动作只有一种合法语义，非法字段在分发前拒绝。 */
export function createDrawingsWriteTool(drawings: ChartAgentDrawingCommands): ChartToolDefinition {
  return {
    ...DRAWINGS_WRITE_METADATA,
    parameters: DrawingsWriteParameters,
    summarizeInput: (input) => {
      const args = input as DrawingsWriteInput
      const subject = args.drawingId ?? args.kind
      return subject ? `${args.action} ${subject}` : args.action
    },
    async execute(input) {
      const args = input as DrawingsWriteInput
      rejectUnusedFields(args, ALLOWED_FIELDS)
      switch (args.action) {
        case 'create': {
          requireFields(
            args,
            ['row', 'kind', 'anchors', 'style'],
            'create needs the target display row, the kind, its defining anchors and a style.stroke.',
          )
          if (args.style?.stroke === undefined) {
            throw new ToolInputValidationError(
              'action=create requires style.stroke. Supply one of the drawing color values.',
            )
          }
          const labels =
            args.labels === undefined
              ? undefined
              : Object.fromEntries(
                  Object.entries(args.labels).flatMap(([key, label]) => {
                    if (label === null) {
                      throw new ToolInputValidationError(
                        'Null labels are only supported on update.',
                      )
                    }
                    return label === undefined ? [] : [[key, label]]
                  }),
                )
          const view = drawings.create({
            row: args.row!,
            kind: args.kind!,
            anchors: args.anchors!,
            style: { ...args.style, stroke: args.style.stroke },
            ...(args.params === undefined ? {} : { params: args.params }),
            ...(labels === undefined ? {} : { labels }),
            ...(args.text === undefined ? {} : { text: args.text }),
            ...optionalDrawingFields(args),
          })
          return jsonResult({ drawing: view }, `Created ${view.kind} at row ${view.row}.`)
        }
        case 'update': {
          requireFields(args, ['drawingId'])
          const patch = {
            ...(args.style === undefined ? {} : { style: args.style }),
            ...(args.params === undefined ? {} : { params: args.params }),
            ...(args.labels === undefined ? {} : { labels: args.labels }),
            ...(args.text === undefined ? {} : { text: args.text }),
            ...optionalDrawingFields(args),
          }
          if (Object.keys(patch).length === 0) {
            const writable = ALLOWED_FIELDS.update.filter((field) => field !== 'drawingId')
            throw new ToolInputValidationError(
              `action=update requires drawingId and at least one of ${writable.join(', ')}.`,
            )
          }
          const view = drawings.update(args.drawingId!, patch)
          return jsonResult({ drawing: view }, `Updated ${view.kind} ${view.id}.`)
        }
        case 'delete': {
          requireFields(args, ['drawingId'])
          const view = drawings.remove(args.drawingId!)
          return jsonResult({ drawing: view }, `Deleted ${view.kind} ${view.id}.`)
        }
      }
    },
  }
}
