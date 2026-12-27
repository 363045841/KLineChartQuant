/**
 * 图表命令测试的最小控制器：只有视图/绘图信号与 spy，不实现任何领域行为。
 *
 * 类型由 `ChartCommandController` 收口；命令目录新增依赖时这里必须显式补齐。
 */
import { createSignal } from '@363045841yyt/klinechart-core/reactivity'
import { vi } from 'vitest'
import type { ChartCommandController } from '../chartCommands'

export function createChartCommandController() {
  return {
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
    scrollByBars: vi.fn(),
    canScrollToLatest: createSignal(false),
    scrollToRight: vi.fn(),
    resetChart: vi.fn(),
    canUndoDrawing: createSignal(false),
    undoDrawing: vi.fn(),
    canRedoDrawing: createSignal(false),
    redoDrawing: vi.fn(),
    selectedDrawingIds: createSignal<ReadonlyArray<string>>([]),
    copyDrawingsToClipboard: vi.fn(() => true),
    pasteDrawings: vi.fn(() => []),
    hasDrawingClipboard: createSignal(false),
    copyDrawings: vi.fn(() => []),
  } satisfies ChartCommandController
}
