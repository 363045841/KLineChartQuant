/**
 * 布局读取边界的周期迁移：把旧周期值转换成 TV/Pine 写法。
 *
 * 旧值只在这里出现一次；迁移后的文档按新值恢复并写回，运行时不再接受旧值。
 */
import type { TimeframeVisibility } from '@363045841yyt/klinechart-plot-contracts'
import { migrateLegacyPeriod, migrateLegacySymbolSpec } from '@/data/provider/legacyPeriods.js'
import type { IndicatorInstanceConfig } from '../../state/indicatorState.js'
import type { LayoutDocument } from '../types.js'

/** 迁移一条周期可见性；`all` 没有周期。 */
function migrateVisibility(
  value: TimeframeVisibility | undefined,
): TimeframeVisibility | undefined {
  if (value === undefined || value.mode === 'all') return value
  const period = migrateLegacyPeriod(value.period)
  return period === value.period ? value : { ...value, period }
}

/** 迁移指标实例的周期可见性。 */
function migrateInstance(instance: IndicatorInstanceConfig): IndicatorInstanceConfig {
  const timeframeVisibility = migrateVisibility(instance.timeframeVisibility)
  return timeframeVisibility === instance.timeframeVisibility
    ? instance
    : { ...instance, timeframeVisibility }
}

/** 迁移视口键 `instrumentId:period` 里的周期；id 本身可能含冒号，从后向前切。 */
function migrateViewportKey(key: string): string {
  const index = key.lastIndexOf(':')
  if (index < 0) return key
  const period = key.slice(index + 1)
  const next = migrateLegacyPeriod(period)
  return next === period ? key : `${key.slice(0, index)}:${next}`
}

/** 迁移视口映射；所有键都不变时返回入参本身。 */
function migrateViewport<T extends NonNullable<LayoutDocument['viewport']>>(viewport: T): T {
  const entries = Object.entries(viewport).map(
    ([key, snapshot]) => [migrateViewportKey(key), snapshot] as const,
  )
  if (entries.every(([key], index) => key === Object.keys(viewport)[index])) return viewport
  return Object.fromEntries(entries) as T
}

/**
 * 迁移整个布局文档里的周期值。
 *
 * @param document 存储或导入的布局文档
 * @returns 没有旧值时返回入参本身
 */
export function migrateLayoutPeriods<T extends LayoutDocument>(document: T): T {
  const currentSymbol =
    document.currentSymbol === undefined || document.currentSymbol === null
      ? document.currentSymbol
      : migrateLegacySymbolSpec(document.currentSymbol)
  const viewport =
    document.viewport === undefined ? undefined : migrateViewport(document.viewport)

  let drawings = document.drawings
  if (drawings !== undefined) {
    const original = drawings
    const migrated = original.map((drawing) => {
      const timeframeVisibility = migrateVisibility(drawing.timeframeVisibility)
      return timeframeVisibility === drawing.timeframeVisibility
        ? drawing
        : { ...drawing, timeframeVisibility }
    })
    if (migrated.some((drawing, index) => drawing !== original[index])) drawings = migrated
  }

  const workspaceEntries = Object.entries(document.workspaces)
  const migratedWorkspaces = workspaceEntries.map(([id, workspace]) => {
    const original = workspace.instances
    const instances = original.map(migrateInstance)
    const changed = instances.some((instance, index) => instance !== original[index])
    return [id, changed ? { ...workspace, instances } : workspace] as const
  })
  const sameWorkspaces = migratedWorkspaces.every(
    ([, workspace], index) => workspace === workspaceEntries[index]![1],
  )
  const workspaces = (sameWorkspaces
    ? document.workspaces
    : Object.fromEntries(migratedWorkspaces)) as T['workspaces']

  if (
    currentSymbol === document.currentSymbol &&
    viewport === document.viewport &&
    drawings === document.drawings &&
    sameWorkspaces
  ) {
    return document
  }
  return {
    ...document,
    ...(currentSymbol === document.currentSymbol ? {} : { currentSymbol }),
    ...(viewport === document.viewport ? {} : { viewport }),
    ...(drawings === document.drawings ? {} : { drawings }),
    workspaces,
  }
}
