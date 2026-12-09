/**
 * 轴配置状态：每个工作区保存完整的轴配置。
 *
 * 默认值只在轴创建时写入一次；读取方不查询默认值、不补字段、不降级。
 * 状态导出即是持久化契约，布局文档与运行时共享同一份事实。
 */

import { GENERIC_ERROR_CODES, KLineChartError } from '@/errors.js'
import {
  computed,
  createSubState,
  type ReadonlySignal,
} from '../../foundation/reactivity/signal.js'
import type { ChartWorkspaceId } from '../../foundation/types/chartView.js'
import { type AxisSide, createAxisConfig, parseAxisId } from '../pane/axisGroups.js'
import type {
  AxisConfig,
  AxisConfigMap,
  AxisRangeConfig,
  AxisScaleConfig,
  AxisWorkspaces,
} from '../pane/axisTypes.js'
import type { PriceRange } from '../scale/index.js'

const EMPTY_CONFIGS: AxisConfigMap = Object.freeze({})

const EMPTY_WORKSPACES: AxisWorkspaces = Object.freeze({
  kline: EMPTY_CONFIGS,
  timeshare: EMPTY_CONFIGS,
})

/** 手动范围必须是有限且有序的数值对。 */
function requireRange(range: PriceRange): PriceRange {
  if (
    !Number.isFinite(range.minPrice) ||
    !Number.isFinite(range.maxPrice) ||
    range.minPrice > range.maxPrice
  )
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '手动范围必须是有限的升序区间')
  return Object.freeze({ minPrice: range.minPrice, maxPrice: range.maxPrice })
}

/** 百分比基准必须是非零有限数值。 */
function requireBaseValue(baseValue: number): number {
  if (!Number.isFinite(baseValue) || baseValue === 0)
    throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, '百分比轴基准必须是非零有限数值')
  return baseValue
}

/** 校验刻度配置的结构约束；非法组合在这里被拒绝。 */
function requireScale(scale: AxisScaleConfig): AxisScaleConfig {
  if (scale.type === 'percent') {
    if (scale.base.mode === 'manual') {
      return Object.freeze({
        type: 'percent',
        base: Object.freeze({ mode: 'manual', value: requireBaseValue(scale.base.value) }),
      })
    }
    return Object.freeze({ type: 'percent', base: Object.freeze({ mode: 'auto' }) })
  }
  return Object.freeze({ type: scale.type })
}

/** 创建逐工作区的完整轴配置状态。 */
export function createAxisState(activeWorkspace: ReadonlySignal<ChartWorkspaceId>) {
  const { signals, readonly: stored } = createSubState({
    workspaces: EMPTY_WORKSPACES,
  })

  const active = computed(() => stored.workspaces()[activeWorkspace()])

  function writeWorkspace(workspaceId: ChartWorkspaceId, configs: AxisConfigMap): void {
    signals.workspaces.set(
      Object.freeze({
        ...stored.workspaces.peek(),
        [workspaceId]: Object.freeze(configs),
      }),
    )
  }

  function requireConfig(axisId: string, workspaceId: ChartWorkspaceId): AxisConfig {
    const config = stored.workspaces.peek()[workspaceId][axisId]
    if (!config)
      throw new KLineChartError(GENERIC_ERROR_CODES.NOT_REGISTERED, `轴 ${axisId} 缺少完整配置`)
    return config
  }

  function patchConfig(
    axisId: string,
    patch: Partial<AxisConfig>,
    workspaceId = activeWorkspace.peek(),
  ): void {
    const current = stored.workspaces.peek()[workspaceId]
    const existing = requireConfig(axisId, workspaceId)
    const next = Object.freeze({ ...existing, ...patch })
    writeWorkspace(workspaceId, { ...current, [axisId]: next })
  }

  /**
   * 一次快照提交多条手动范围。
   *
   * 先逐条校验，全部合法后才写一次状态；任一轴没有手动范围时整批拒绝，
   * 不留下部分写入。
   */
  function commitManualRanges(
    entries: ReadonlyArray<{ readonly axisId: string; readonly range: PriceRange }>,
  ): void {
    if (entries.length === 0) return
    const workspaceId = activeWorkspace.peek()
    const current = stored.workspaces.peek()[workspaceId]
    const next: Record<string, AxisConfig> = { ...current }
    for (const { axisId, range } of entries) {
      const config = current[axisId]
      if (config?.range.mode !== 'manual' || config.range.range === null)
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_STATE, `轴 ${axisId} 没有手动范围`)
      next[axisId] = Object.freeze({
        ...config,
        range: Object.freeze({ mode: 'manual', range: requireRange(range) }),
      })
    }
    writeWorkspace(workspaceId, next)
  }

  const state = {
    readonly: {
      workspaces: stored.workspaces,
      configs: active,
    },
    actions: {
      /** 布局恢复：整份轴配置一次写入；两个工作区都必须存在。 */
      restore(workspaces: AxisWorkspaces): void {
        signals.workspaces.set(
          Object.freeze({
            kline: Object.freeze({ ...workspaces.kline }),
            timeshare: Object.freeze({ ...workspaces.timeshare }),
          }),
        )
      },
      /**
       * 轴集合同步：为当前声明的每条轴补齐完整配置，并移除已不存在的轴。
       *
       * 这是轴配置唯一的创建入口；读取路径不会调用它。
       *
       * @param workspaceId 当前工作区
       * @param axisIds 本帧声明的全部轴身份
       */
      synchronize(workspaceId: ChartWorkspaceId, axisIds: ReadonlySet<string>): void {
        const current = stored.workspaces.peek()[workspaceId]
        const entries = [...axisIds].map((axisId) => {
          const existing = current[axisId]
          if (existing) return [axisId, existing] as const
          const parsed = parseAxisId(axisId)
          if (!parsed)
            throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, `轴身份不合法：${axisId}`)
          return [axisId, createAxisConfig(workspaceId, parsed.groupKey)] as const
        })
        const unchanged =
          Object.keys(current).length === entries.length &&
          entries.every(([axisId, config]) => current[axisId] === config)
        if (unchanged) return
        writeWorkspace(workspaceId, Object.fromEntries(entries))
      },
      /** 命令在轴声明刚出现时显式创建配置；读取路径不调用。 */
      createAxis(axisId: string, workspaceId = activeWorkspace.peek()): AxisConfig {
        const parsed = parseAxisId(axisId)
        if (!parsed)
          throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, `轴身份不合法：${axisId}`)
        const current = stored.workspaces.peek()[workspaceId]
        const existing = current[axisId]
        if (existing) return existing
        const config = createAxisConfig(workspaceId, parsed.groupKey)
        writeWorkspace(workspaceId, { ...current, [axisId]: config })
        return config
      },
      setScale(axisId: string, scale: AxisScaleConfig, workspaceId = activeWorkspace.peek()): void {
        patchConfig(axisId, { scale: requireScale(scale) }, workspaceId)
      },
      setRange(axisId: string, range: AxisRangeConfig): void {
        if (range.mode === 'manual')
          patchConfig(axisId, {
            range: Object.freeze({
              mode: 'manual',
              range: range.range === null ? null : requireRange(range.range),
            }),
          })
        else patchConfig(axisId, { range: Object.freeze({ mode: range.mode }) })
      },
      setSide(axisId: string, side: AxisSide): void {
        patchConfig(axisId, { side })
      },
      /** 交互平移/缩放只修改已初始化的手动范围。 */
      setManualRange(axisId: string, range: PriceRange): void {
        commitManualRanges([{ axisId, range }])
      },
      /** Pane 级平移等批量手势一次提交全部手动范围，避免中间态与多次通知。 */
      setManualRanges(
        entries: ReadonlyArray<{ readonly axisId: string; readonly range: PriceRange }>,
      ): void {
        commitManualRanges(entries)
      },
      /** 首帧回填手动范围；只写当前工作区，且不覆盖已有范围。 */
      seedManualRanges(entries: ReadonlyArray<{ axisId: string; range: PriceRange }>): void {
        if (entries.length === 0) return
        const current = stored.workspaces.peek()[activeWorkspace.peek()]
        const next = { ...current }
        let changed = false
        for (const { axisId, range } of entries) {
          const config = current[axisId]
          if (config?.range.mode !== 'manual' || config.range.range !== null) continue
          next[axisId] = Object.freeze({
            ...config,
            range: Object.freeze({ mode: 'manual', range: requireRange(range) }),
          })
          changed = true
        }
        if (changed) writeWorkspace(activeWorkspace.peek(), next)
      },
      /** 重置为当前工作区的创建配置；默认值在这里显式写入，而不是读取时补。 */
      resetAxis(axisId: string): void {
        const parsed = parseAxisId(axisId)
        if (!parsed)
          throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_PARAM, `轴身份不合法：${axisId}`)
        const current = stored.workspaces.peek()[activeWorkspace.peek()]
        writeWorkspace(activeWorkspace.peek(), {
          ...current,
          [axisId]: createAxisConfig(activeWorkspace.peek(), parsed.groupKey),
        })
      },
      /** 品种变化清空所有手动范围，保留模式、显示侧与刻度。 */
      resetAllRanges(): void {
        const workspaces = stored.workspaces.peek()
        let changed = false
        const next = Object.fromEntries(
          Object.entries(workspaces).map(([workspaceId, configs]) => {
            const axes = Object.fromEntries(
              Object.entries(configs).map(([axisId, config]) => {
                if (config.range.mode !== 'manual' || config.range.range === null)
                  return [axisId, config]
                changed = true
                return [
                  axisId,
                  Object.freeze({
                    ...config,
                    range: Object.freeze({ mode: 'manual', range: null }),
                  }),
                ]
              }),
            )
            return [workspaceId, Object.freeze(axes)]
          }),
        )
        if (changed) signals.workspaces.set(Object.freeze(next) as AxisWorkspaces)
      },
    },
    dispose(): void {
      signals.workspaces.set(EMPTY_WORKSPACES)
    },
  }
  return state
}

export type AxisStateModule = ReturnType<typeof createAxisState> & { dispose(): void }
