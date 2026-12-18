import { createDrawingState } from '@/engine/state/drawingState.js'
import type { KLineData } from '@/foundation/types/price.js'
import { DrawingCommands } from '../../model/impl/DrawingCommands.js'
import { DrawingDocument } from '../../model/impl/DrawingDocument.js'

/** 文档夹具的可选当前行情；默认没有 K 线，价格行为不会捕获来源快照。 */
export interface DrawingDocumentFixtureOptions {
  readonly period?: string | (() => string)
  readonly series?: readonly KLineData[] | (() => readonly KLineData[])
}

export function createDrawingDocumentFixture(
  getSymbolKey: () => string | undefined = () => undefined,
  options: DrawingDocumentFixtureOptions = {},
) {
  const periodOption = options.period
  const seriesOption = options.series
  const getCurrentPeriod =
    typeof periodOption === 'function' ? periodOption : () => periodOption ?? ''
  const getCurrentSeries =
    typeof seriesOption === 'function' ? seriesOption : () => seriesOption ?? []
  const state = createDrawingState()
  const document = new DrawingDocument({
    drawingState: state,
    hasPaneId: (paneId) => paneId === 'main',
    getWorkspaceId: () => 'kline',
    getSymbolKey,
    getCurrentPeriod,
    getCurrentSeries,
  })
  return { state, document, getCurrentPeriod, getCurrentSeries }
}

export function createDrawingCommandsFixture(requestDraw: () => void = () => {}) {
  const { state, document } = createDrawingDocumentFixture()
  const commands = new DrawingCommands({ document, requestDraw })
  return { state, document, commands }
}
