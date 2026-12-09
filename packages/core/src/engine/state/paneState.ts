/** Pane 配置独立于指标执行环境；尺寸比例只存于 paneSpecs，像素布局不写回配置。 */
import { batch, computed, createSubState } from '../../foundation/reactivity/signal.js'
import { ChartWorkspaceId } from '../../foundation/types/chartView.js'
import type { LayoutWorkspaces } from '../layout/index.js'
import { paneSpecsEqual } from '../pane/impl/paneConfiguration.js'
import type { PaneGeometry, PaneSpec } from '../pane/types.js'
import { MAIN_PANE_ID } from '../pane/types.js'

type PaneWorkspace = Readonly<{
  paneSpecs: ReadonlyArray<PaneSpec>
}>

/** 创建不可变配置；调用方的数组与规格不能穿透状态边界。 */
function snapshotWorkspace(specs: ReadonlyArray<PaneSpec>): PaneWorkspace {
  return Object.freeze({
    paneSpecs: Object.freeze(
      specs.map((spec) =>
        Object.freeze({
          ...spec,
          ...(spec.capabilities ? { capabilities: Object.freeze({ ...spec.capabilities }) } : {}),
        }),
      ),
    ),
  })
}

/** 没有用户布局的工作区从单主图开始，不依赖指标目录补齐窗格。 */
function initialWorkspace(): PaneWorkspace {
  return snapshotWorkspace([{ id: MAIN_PANE_ID, ratio: 1, visible: true }])
}

/** 轴列几何逐项比较：列宽不变但列的轴身份或显示侧变化时也必须广播。 */
function axisColumnsEqual(
  previous: PaneGeometry['axisColumns'],
  next: PaneGeometry['axisColumns'],
): boolean {
  return (
    previous.length === next.length &&
    previous.every((column, index) => {
      const target = next[index]!
      return (
        column.axisId === target.axisId &&
        column.side === target.side &&
        column.left === target.left &&
        column.width === target.width
      )
    })
  )
}

/** 配置由恢复和用户命令写入；指标是否加载不参与 pane 的存在性、顺序或高度。 */
export function createPaneState() {
  const { signals, readonly: stored } = createSubState({
    activeWorkspace: ChartWorkspaceId.KLine as ChartWorkspaceId,
    paneGeometry: Object.freeze([]) as ReadonlyArray<PaneGeometry>,
    workspaces: Object.freeze({
      kline: initialWorkspace(),
      timeshare: initialWorkspace(),
    }) as Readonly<Record<ChartWorkspaceId, PaneWorkspace>>,
  })
  const current = computed(() => stored.workspaces()[stored.activeWorkspace()])
  const readonly = {
    ...stored,
    paneSpecs: computed(() => current().paneSpecs),
    paneRatios: computed(() =>
      Object.freeze(Object.fromEntries(current().paneSpecs.map((spec) => [spec.id, spec.ratio]))),
    ),
  }

  /** Action 直接读取原始配置，支持同一 batch 内连续提交。 */
  function currentWorkspace(): PaneWorkspace {
    return stored.workspaces.peek()[stored.activeWorkspace.peek()]
  }

  /** 用一次不可变快照提交当前工作区。 */
  function writeActive(next: PaneWorkspace): void {
    const previous = currentWorkspace()
    if (paneSpecsEqual(previous.paneSpecs, next.paneSpecs)) return
    signals.workspaces.set(
      Object.freeze({
        ...stored.workspaces.peek(),
        [stored.activeWorkspace.peek()]: next,
      }),
    )
  }

  return {
    readonly,
    actions: {
      /** 协调者唯一发布入口：几何与列身份一次提交，数值不变时不广播。 */
      setPaneGeometry(geometry: ReadonlyArray<PaneGeometry>): void {
        const previous = stored.paneGeometry.peek()
        if (
          previous.length === geometry.length &&
          previous.every((pane, index) => {
            const next = geometry[index]!
            return (
              pane.id === next.id &&
              pane.top === next.top &&
              pane.height === next.height &&
              pane.leftAxisWidth === next.leftAxisWidth &&
              pane.rightAxisWidth === next.rightAxisWidth &&
              axisColumnsEqual(pane.axisColumns, next.axisColumns)
            )
          })
        )
          return
        signals.paneGeometry.set(
          Object.freeze(
            geometry.map((pane) =>
              Object.freeze({
                ...pane,
                axisColumns: Object.freeze(
                  pane.axisColumns.map((column) => Object.freeze({ ...column })),
                ),
              }),
            ),
          ),
        )
      },
      /** 切换指标工作区，同时保留仍被全局对象占用的容器身份。 */
      setActiveWorkspace(
        workspaceId: ChartWorkspaceId,
        retainedPaneIds: ReadonlySet<string> = new Set(),
      ): void {
        if (stored.activeWorkspace.peek() === workspaceId) return
        const previous = currentWorkspace()
        const target = stored.workspaces.peek()[workspaceId]
        const additions = previous.paneSpecs.filter(
          (pane) =>
            retainedPaneIds.has(pane.id) && !target.paneSpecs.some((spec) => spec.id === pane.id),
        )
        batch(() => {
          if (additions.length > 0) {
            signals.workspaces.set(
              Object.freeze({
                ...stored.workspaces.peek(),
                [workspaceId]: snapshotWorkspace([...target.paneSpecs, ...additions]),
              }),
            )
          }
          signals.activeWorkspace.set(workspaceId)
        })
      },
      /** 原样恢复完整布局，包含尚未加载指标的窗格。 */
      restoreWorkspaces(workspaces: LayoutWorkspaces): void {
        const restore = (workspaceId: ChartWorkspaceId): PaneWorkspace =>
          snapshotWorkspace(workspaces[workspaceId].paneSpecs.map((spec) => ({ ...spec })))
        signals.workspaces.set(
          Object.freeze({
            kline: restore(ChartWorkspaceId.KLine),
            timeshare: restore(ChartWorkspaceId.TimeShare),
          }),
        )
      },
      /** 更新现有窗格的权重，不维护第二份比例状态。 */
      setPaneRatios(ratios: Readonly<Record<string, number>>): void {
        writeActive(
          snapshotWorkspace(
            currentWorkspace().paneSpecs.map((spec) => ({
              ...spec,
              ratio: ratios[spec.id] ?? spec.ratio,
            })),
          ),
        )
      },
      /** 一次提交完整规格；比例只来自本次配置，不再接收第二份权重。 */
      commitLayout(specs: ReadonlyArray<PaneSpec>): void {
        writeActive(snapshotWorkspace(specs))
      },
    },
    dispose(): void {
      batch(() => {
        signals.paneGeometry.set(Object.freeze([]))
        signals.activeWorkspace.set(ChartWorkspaceId.KLine)
        signals.workspaces.set(
          Object.freeze({ kline: initialWorkspace(), timeshare: initialWorkspace() }),
        )
      })
    },
  }
}

export type PaneStateModule = ReturnType<typeof createPaneState>
