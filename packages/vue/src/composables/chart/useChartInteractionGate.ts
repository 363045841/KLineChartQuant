/**
 * 图表交互门：把指针占用图表的原始状态收成一个只读 busy，供 hover 浮层统一消费。
 *
 * 这是 UI 策略层：core 只提供 `isDragging`、当前绘图工具与区间选择等原始状态，
 * 门负责把它们合成一个“现在不要响应 hover”的结论，浮层不再各自判断。
 */

import {
  type ChartController,
  CURSOR_DRAWING_TOOL_ID,
} from '@363045841yyt/klinechart-core/controllers'
import type { ReadonlySignal } from '@363045841yyt/klinechart-core/reactivity'
import { useSignalSource } from '@vue-src/utils/signalBridge.js'
import { type ComputedRef, computed, type Ref } from 'vue'
import { useControllerSignalValue } from './useControllerSignal.js'

/** 门只依赖控制器里的交互快照；测试可以传最小替身。 */
export type ChartInteractionGateController = Pick<ChartController, 'interactionState'>

/** 门只依赖绘图控制器暴露的指针占用信号。 */
export interface ChartInteractionGateDrawing {
  readonly pointerActive: ReadonlySignal<boolean>
}

/** 交互门的输入：core 原始状态与 chart 层 UI 模式。 */
export interface ChartInteractionGateOptions {
  readonly controller: Readonly<Ref<ChartInteractionGateController | null>>
  /** 绘图交互控制器：拖拽锚点/图元、复制待定与框选期间占用指针。 */
  readonly drawingController: Readonly<Ref<ChartInteractionGateDrawing | null>>
  /** 当前绘图工具；非 cursor 时视为绘图模式。 */
  readonly drawingToolId: Readonly<Ref<string>>
  /** 区间选择是 UI 模式，同样占用指针。 */
  readonly rangeSelectMode: Readonly<Ref<boolean>>
}

/** 交互门输出。 */
export interface ChartInteractionGate {
  /** 指针、绘图或区间选择占用图表时为 true；hover 浮层应退出命中。 */
  readonly busy: ComputedRef<boolean>
  /** 绘图指针会话（拖拽 / 框选 / 复制待定 / 放置）进行中；画布浮层应让位。 */
  readonly drawingPointerActive: ComputedRef<boolean>
}

/**
 * 创建图表交互门。
 *
 * @param options core 控制器、绘图工具与区间选择模式
 * @returns 只读 busy 结论
 */
export function useChartInteractionGate(
  options: ChartInteractionGateOptions,
): ChartInteractionGate {
  const isDragging = useControllerSignalValue(
    options.controller,
    (chart) => chart.interactionState,
    (snapshot) => snapshot.isDragging,
    () => false,
  )
  const drawingPointerActive = useSignalSource(
    () => options.drawingController.value?.pointerActive,
    (value) => value,
    () => false,
  )

  const busy = computed(
    () =>
      isDragging.value ||
      drawingPointerActive.value ||
      options.drawingToolId.value !== CURSOR_DRAWING_TOOL_ID ||
      options.rangeSelectMode.value,
  )

  return { busy, drawingPointerActive }
}
