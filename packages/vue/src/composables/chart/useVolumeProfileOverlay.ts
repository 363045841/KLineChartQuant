/**
 * 市场轮廓覆盖层投影 composable：将 Core 的 `computeMarketProfileSnapshot` 与主图价格轴
 * `priceToY` 逐帧对齐，生成可供 DOM 渲染的 POC、70% 价值区（VAH/VAL）与价格分箱行。
 */
import {
  computeMarketProfileSnapshot,
  formatLegendPrice,
  type KLineData,
  priceAxisId,
  type VolumeProfileDisplayMode,
} from '@363045841yyt/klinechart-core'
import { type ChartController, MAIN_PANE_ID } from '@363045841yyt/klinechart-core/controllers'
import { type Ref, shallowRef, watch } from 'vue'

/** 覆盖层所需的最小控制器契约。 */
export type VolumeProfileOverlayController = Pick<
  ChartController,
  'useRenderer' | 'removeRenderer' | 'requestRender'
>

/** 单行分箱的像素几何与体量占比。 */
export interface ProjectedProfileRow {
  readonly index: number
  readonly top: number
  readonly height: number
  readonly widthPct: number
  readonly upSharePct: number
  readonly downSharePct: number
  readonly inValueArea: boolean
  readonly isPoc: boolean
  readonly tpoLetters: string
}

/** 当前帧市场轮廓的完整像素投影。 */
export interface ProjectedMarketProfile {
  readonly paneTop: number
  readonly paneHeight: number
  readonly vaTop: number
  readonly vaHeight: number
  readonly vahLabel: string
  readonly valLabel: string
  readonly pocY: number
  readonly pocVisible: boolean
  readonly pocLabel: string
  readonly rows: ReadonlyArray<ProjectedProfileRow>
}

const LAYER_ID = 'market-profile-vrvp-overlay'

/**
 * 订阅主图绘制帧并计算 VRVP / SVP / TPO 屏幕像素投影。
 *
 * @param controllerRef 图表控制器引用
 * @param modeRef 轮廓模式引用
 */
export function useVolumeProfileOverlay(
  controllerRef: Readonly<Ref<VolumeProfileOverlayController | null>>,
  modeRef: Readonly<Ref<VolumeProfileDisplayMode | undefined>>,
) {
  const projected = shallowRef<ProjectedMarketProfile | null>(null)

  watch(
    [controllerRef, modeRef],
    ([chart, activeMode], _, onCleanup) => {
      if (!chart || !activeMode || activeMode === 'off') {
        projected.value = null
        return
      }
      chart.useRenderer({
        id: LAYER_ID,
        role: 'overlay',
        pane: MAIN_PANE_ID,
        z: 0,
        visible: true,
        paint: (ctx) => {
          const allBars = ctx.data as readonly KLineData[]
          const start = Math.max(0, ctx.range.start)
          const end = Math.min(allBars.length, ctx.range.end)
          const slice = allBars.slice(start, end)
          if (slice.length < 2) {
            projected.value = null
            return
          }
          const snapshot = computeMarketProfileSnapshot(slice, {
            mode: activeMode,
            rowCount: activeMode === 'tpo' ? 20 : 24,
            valueAreaPercent: 0.7,
          })
          if (!snapshot || snapshot.maxRowVolume <= 0) {
            projected.value = null
            return
          }
          const { pane } = ctx
          const axis = pane.axis(priceAxisId(pane.id))
          const vahRawY = axis.priceToY(snapshot.vah)
          const valRawY = axis.priceToY(snapshot.val)
          const vaTop = Math.max(0, Math.min(vahRawY, valRawY))
          const vaBottom = Math.min(pane.height, Math.max(vahRawY, valRawY))
          const pocY = axis.priceToY(snapshot.poc)

          const rows: ProjectedProfileRow[] = []
          for (const row of snapshot.rows) {
            if (row.totalVolume <= 0) continue
            const yHigh = axis.priceToY(row.highPrice)
            const yLow = axis.priceToY(row.lowPrice)
            const top = Math.min(yHigh, yLow)
            const bottom = Math.max(yHigh, yLow)
            if (bottom < 0 || top > pane.height) continue
            const clampedTop = Math.max(0, top)
            const clampedBottom = Math.min(pane.height, bottom)
            const height = Math.max(2, clampedBottom - clampedTop - 1)
            const widthPct = Math.max(
              3,
              Math.min(100, (row.totalVolume / snapshot.maxRowVolume) * 100),
            )
            const upSharePct =
              row.totalVolume > 0 ? Math.round((row.upVolume / row.totalVolume) * 100) : 50
            rows.push({
              index: row.index,
              top: clampedTop,
              height,
              widthPct,
              upSharePct,
              downSharePct: 100 - upSharePct,
              inValueArea: row.inValueArea,
              isPoc: row.isPoc,
              tpoLetters: row.tpoLetters,
            })
          }

          projected.value = {
            paneTop: pane.top,
            paneHeight: pane.height,
            vaTop,
            vaHeight: Math.max(0, vaBottom - vaTop),
            vahLabel: formatLegendPrice(snapshot.vah),
            valLabel: formatLegendPrice(snapshot.val),
            pocY,
            pocVisible: pocY >= 0 && pocY <= pane.height,
            pocLabel: formatLegendPrice(snapshot.poc),
            rows,
          }
        },
        dispose: () => {
          projected.value = null
        },
      })
      chart.requestRender()
      onCleanup(() => {
        chart.removeRenderer(LAYER_ID)
        projected.value = null
      })
    },
    { immediate: true },
  )

  return { projected }
}
