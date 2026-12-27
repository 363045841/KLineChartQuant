/**
 * 绘图模块唯一公开入口。
 *
 * 只做重导出：模块契约在 `./types.ts`，实现按职责分散在
 * `model/`、`session/`、`geometry/`、`interaction/`、`magnet/`、`render/` 的 `impl/` 下。
 * 模块外调用方依赖本文件，禁止指向内部实现路径。
 */

/** foundation 拥有的渲染 primitive 契约，按模块公开面重导出。 */
export type { Point } from '../../foundation/geometry/index.js'
export type {
  AreaPrimitive,
  ArrowPrimitive,
  DrawingLabelPosition,
  DrawingPrimitive,
  DrawingStyle,
  LinePrimitive,
  PointPrimitive,
  TextPrimitive,
} from '../../foundation/plugin/index.js'
export { resolveDrawingRenderAxis } from './geometry/impl/drawingAxis.js'
export { projectDrawingsForFrame } from './geometry/impl/frameProjection.js'
export { computeLinearRegression } from './geometry/impl/linearRegression.js'
export type {
  AngleLockOptions,
  DrawingFrame,
  DrawingFrameAxis,
  DrawingLine,
  DrawingPointerAnchor,
  DrawingTextMeasure,
  DrawingTextStyle,
  InteractionDrawingAnchor,
  LineHandle,
  LineHandleAxis,
  PointerCoordinates,
  ResolveDrawingPointerOptions,
  ResolvedInteractionAnchor,
} from './geometry/types.js'
export type { DrawingLineLabelTarget } from './interaction/impl/interaction.js'
export { DrawingInteractionController } from './interaction/impl/interaction.js'
export { isDrawingToolId } from './interaction/impl/toolConfig.js'
export type {
  DragFollow,
  DrawingControlTarget,
  DrawingDragTarget,
  DrawingSelectionMarquee,
  DrawingSnapIndicator,
  DrawingToolbarSnapshot,
  DrawingToolId,
  HitResult,
  LineLabelTarget,
  MovingAnchor,
} from './interaction/types.js'
export {
  BOX_SELECT_DRAWING_TOOL_ID,
  CURSOR_DRAWING_TOOL_ID,
  DEFAULT_DRAWING_TOOLBAR,
} from './interaction/types.js'

export { snapPointer } from './magnet/impl/snapPointer.js'
export type {
  ActiveMagnetMode,
  MagnetSnapConfig,
  MagnetSnapSources,
  SnapCandidate,
  SnapIndicatorValue,
  SnapLine,
  SnapResult,
  SnapSource,
} from './magnet/types.js'
export { MAGNET_RADIUS_STRONG, MAGNET_RADIUS_WEAK, MagnetMode } from './magnet/types.js'

export { DrawingCommands } from './model/impl/DrawingCommands.js'
export { DrawingDocument } from './model/impl/DrawingDocument.js'
export type { DrawingInputAnchorAxes } from './model/impl/drawingKindSpecs.js'
export {
  AGENT_DRAWING_KINDS,
  DRAWING_KIND_VALUES,
  drawingInputAxes,
  drawingKindDefaultStyle,
  drawingKindName,
  drawingKindSettings,
  drawingSlotAxes,
  migrateDrawingParams,
  resolveDrawingLabel,
} from './model/impl/drawingKindSpecs.js'
export {
  defaultLabelTarget,
  drawingLabelSpecs,
  drawingLabelTargetName,
  drawingLabelTargets,
  readDrawingLabel,
} from './model/impl/drawingLabels.js'
export { normalizeImportedDrawing } from './model/impl/drawingNormalization.js'
export { filterDrawingsInScope, isDrawingInScope } from './model/impl/drawingScope.js'
export {
  applyDrawingSettings,
  drawingSettingsSchemaFor,
  persistableDrawingSettings,
  projectFinerTimeframeSetting,
  readDrawingSettings,
} from './model/impl/drawingSettings.js'
export { isDrawingVisibleInPeriod } from './model/impl/drawingTimeframeVisibility.js'
export type {
  DrawingToolbarGroup,
  DrawingToolbarGroupId,
  DrawingToolbarSection,
  DrawingToolbarTool,
} from './model/impl/drawingToolbar.js'
export {
  DRAWING_TOOLBAR_CATALOG,
  drawingToolbarGroupTitle,
  isDurableDrawingTool,
  resolveDrawingToolbar,
} from './model/impl/drawingToolbar.js'
export { getDrawingInputAnchorCount } from './model/impl/materializeAnchors.js'
export type {
  CreateDrawingInput,
  DrawingAnchorCommandInput,
  DrawingCommandsDependencies,
  DrawingCommandsDocumentPort,
  DrawingDocumentDependencies,
  DrawingDuplicatePlacement,
  DrawingScope,
  DrawingStyleKey,
  PaneDrawingScope,
  UpdateDrawingPatch,
} from './model/types.js'
export { DrawingStore } from './render/impl/DrawingStore.js'
export {
  createDrawingObjectLayers,
  type DrawingObjectLayerDependencies,
} from './render/impl/drawingObjectLayers.js'
export {
  createDrawingObjectLayer,
  createDrawingOverlayLayer,
  createDrawingSessionLayer,
  createIndicatorDrawingLayer,
  drawingObjectLayerId,
} from './render/impl/plugin.js'
export { createDefaultPrimitiveRendererSet } from './render/impl/primitiveRendererSet.js'
export type {
  DrawingPaintScope,
  DrawingSource,
  DrawingStoreDeps,
  PrimitiveRendererSet,
} from './render/types.js'
export { clearDrawingSelection, toggleDrawingSelection } from './session/impl/DrawingSelection.js'
export type { DrawingLevel, LabeledDrawingLevel } from './shape/levels.js'
export {
  BUILTIN_DRAWING_TYPES,
  DrawingTypeRegistry,
  registerBuiltinDrawingTypes,
  requireDrawingType,
} from './shape/registry.js'
export { DRAWING_SETTING_TAB } from './shape/settings.js'
export type { StyleFieldSpec } from './shape/style.js'
export {
  allStyleFields,
  DRAWING_ARROW_OPTIONS,
  DRAWING_LINE_STYLE_OPTIONS,
  DRAWING_STYLE_FIELDS,
} from './shape/style.js'
export type {
  DrawingFillHit,
  DrawingGroupId,
  DrawingProjection,
  DrawingType,
  ShapeArea,
  ShapeGeometry,
} from './shape/types.js'

export { createDrawingTemplateStore } from './template/impl/indexedDbTemplateStore.js'
export {
  captureDrawingTemplate,
  templateSettingsFor,
} from './template/impl/templateMapping.js'
export type { DrawingTemplate, DrawingTemplateStore } from './template/types.js'

/** 图元领域模型契约。 */
export type {
  DrawingGeometry,
  DrawingKind,
  DrawingLabel,
  DrawingLabelSide,
  DrawingLabels,
  DrawingLabelsPatch,
  DrawingLabelTarget,
  DrawingLabelTargetSpec,
  DrawingObject,
  DrawingText,
  DrawingTextAlign,
  DrawingTextInput,
  DrawingTextVerticalAlign,
  DrawingTimeframeVisibility,
  DrawingWorkspaceId,
  PersistedDrawingAnchor,
  ResolvedDrawingAnchor,
  ResolvedDrawingObject,
} from './types.js'
