/**
 * 市场轮廓覆盖层（VRVP / SVP / TPO）：在 Core Scene 的 overlay 层带以公共原语绘制
 * 右对齐筹码条、价值区（VAH / VAL）、POC 线与 TPO 字母矩阵。
 *
 * 层级由 Scene 目标带（main 0 / drawing 1 / overlay 2）唯一决定，天然高于网格线与 K 线、
 * 低于十字线，不在 Vue 层叠加 DOM 覆盖层或自定义 z-index。
 */
import {
  computeMarketProfileSnapshot,
  type MarketProfileSnapshot,
} from '../../components/volumeProfile/impl/marketProfile.js'
import { makePluginLayerId } from '../../foundation/plugin/impl/rendererLayerId.js'
import type { BoundRenderContext } from '../../foundation/plugin/index.js'
import { RENDERER_PRIORITY } from '../../foundation/plugin/index.js'
import { getFont } from '../../foundation/tokens/fonts.js'
import { resolveThemeColors } from '../../foundation/tokens/index.js'
import { ChartDataViewId } from '../../foundation/types/chartView.js'
import type { KLineData } from '../../foundation/types/price.js'
import { submitPrimitives } from '../../rendering/primitives/impl/paint.js'
import type { PaintPrimitive } from '../../rendering/primitives/types.js'
import type { DrawListLayer } from '../../rendering/scene/types.js'
import { formatLegendPrice } from '../legend/index.js'
import { MARKET_PROFILE_OVERLAY_LAYER_ID } from './rendererIds.js'

/** 覆盖层宽度占 Pane 宽度的比例与像素上限，保持右侧探测区不遮挡主图视野。 */
const OVERLAY_WIDTH_RATIO = 0.34
const OVERLAY_MAX_WIDTH = 220

/** 价值区默认覆盖比例（CME 70%）。 */
const VALUE_AREA_PERCENT = 0.7

/** 各模式价格分箱档数：TPO 需要给字母矩阵留出更高行高，档数略少。 */
const ROW_COUNT_BY_MODE = {
  vrvp: 24,
  svp: 24,
  tpo: 20,
} as const

const LABEL_FONT = getFont(11)
const TAG_HEIGHT = 14
const LABEL_INSET = 4
const MIN_BAR_WIDTH_RATIO = 0.03

interface ProfileCache {
  readonly key: readonly unknown[]
  readonly snapshot: MarketProfileSnapshot | null
}

/** 两张缓存键逐项引用相等时，复用上一帧快照。 */
function sameCacheKey(previous: readonly unknown[], next: readonly unknown[]): boolean {
  return (
    previous.length === next.length &&
    previous.every((value, index) => Object.is(value, next[index]))
  )
}

/**
 * 市场轮廓覆盖层：注册到价格序列的附属 overlay 层，显隐由 `volumeProfileMode` 设置投影决定。
 *
 * @param paneId 所属 Pane（价格序列所在 Pane）
 */
export function createMarketProfileOverlayLayer(paneId: string): DrawListLayer<BoundRenderContext> {
  let cache: ProfileCache | null = null

  return {
    kind: 'draw-list',
    id: MARKET_PROFILE_OVERLAY_LAYER_ID,
    role: 'overlay',
    pane: paneId,
    // 位于最新价/对比线之上、足迹与极值标记之下；同属 overlay 目标带，稳定高于网格与 K 线。
    z: RENDERER_PRIORITY.OVERLAY - 10,
    visible: true,
    paint(context) {
      if (context.dataView !== ChartDataViewId.KLine) return
      const mode = context.settings?.volumeProfileMode
      if (mode !== 'vrvp' && mode !== 'svp' && mode !== 'tpo') return

      const { axis, data, range, pane, paneWidth, dpr } = context
      const allBars = data as readonly KLineData[]
      const start = Math.max(0, range.start)
      const end = Math.min(allBars.length, range.end)
      if (end - start < 2 || !(pane.height > 0) || !(paneWidth > 0)) return

      const key = [data, context.dataRevision, start, end, mode] as const
      let snapshot: MarketProfileSnapshot | null
      if (cache !== null && sameCacheKey(cache.key, key)) {
        snapshot = cache.snapshot
      } else {
        snapshot = computeMarketProfileSnapshot(allBars.slice(start, end), {
          mode,
          rowCount: ROW_COUNT_BY_MODE[mode],
          valueAreaPercent: VALUE_AREA_PERCENT,
        })
        cache = { key, snapshot }
      }
      if (!snapshot || !(snapshot.maxRowVolume > 0)) return

      const colors = resolveThemeColors(
        context.theme,
        context.isAsiaMarket,
        context.colorPresetSettings,
      )
      const profileColors = colors.volumeProfile
      const paneHeight = pane.height
      const overlayWidth = Math.min(paneWidth * OVERLAY_WIDTH_RATIO, OVERLAY_MAX_WIDTH)
      const right = paneWidth
      const left = right - overlayWidth
      const commands: PaintPrimitive[] = []

      const vahY = axis.priceToY(snapshot.vah)
      const valY = axis.priceToY(snapshot.val)
      const vaTop = Math.max(0, Math.min(vahY, valY))
      const vaBottom = Math.min(paneHeight, Math.max(vahY, valY))
      const vaVisible = vaBottom > vaTop

      // 1. 价值区带（最底层，半透明底色 + 上下边界虚线）
      if (vaVisible) {
        commands.push({
          kind: 'rect',
          x: left,
          y: vaTop,
          width: overlayWidth,
          height: vaBottom - vaTop,
          color: profileColors.valueAreaBand,
        })
        commands.push({
          kind: 'stroke',
          paths: [
            [
              { x: left, y: vahY },
              { x: right, y: vahY },
            ],
          ],
          color: profileColors.valueAreaHigh,
          width: 1,
          dash: [3, 3],
        })
        commands.push({
          kind: 'stroke',
          paths: [
            [
              { x: left, y: valY },
              { x: right, y: valY },
            ],
          ],
          color: profileColors.valueAreaLow,
          width: 1,
          dash: [3, 3],
        })
      }

      // 2. 每档筹码条 / TPO 字母矩阵（按价格档排序，由轴投影裁剪到 Pane 内）
      for (const row of snapshot.rows) {
        if (!(row.totalVolume > 0)) continue
        const yHigh = axis.priceToY(row.highPrice)
        const yLow = axis.priceToY(row.lowPrice)
        const top = Math.min(yHigh, yLow)
        const bottom = Math.max(yHigh, yLow)
        if (bottom < 0 || top > paneHeight) continue
        const clampedTop = Math.max(0, top)
        const clampedBottom = Math.min(paneHeight, bottom)
        const rowHeight = Math.max(2, clampedBottom - clampedTop - 1)
        const centerY = clampedTop + rowHeight / 2

        if (mode === 'tpo') {
          if (!row.tpoLetters) continue
          commands.push({
            kind: 'text',
            text: row.tpoLetters,
            x: right - LABEL_INSET,
            y: centerY,
            font: LABEL_FONT,
            color: row.isPoc ? colors.foreground : colors.text.secondary,
            align: 'right',
            baseline: 'middle',
          })
          continue
        }

        const barRatio = Math.min(
          1,
          Math.max(MIN_BAR_WIDTH_RATIO, row.totalVolume / snapshot.maxRowVolume),
        )
        const barWidth = overlayWidth * barRatio
        const purchaseShare = Math.min(1, Math.max(0, row.upVolume / row.totalVolume))
        const downWidth = barWidth * (1 - purchaseShare)
        const upWidth = barWidth - downWidth
        const trackLeft = right - barWidth
        const downColor = row.inValueArea ? profileColors.valueAreaDown : profileColors.down
        const upColor = row.inValueArea ? profileColors.valueAreaUp : profileColors.up
        if (downWidth > 0) {
          commands.push({
            kind: 'rect',
            x: trackLeft,
            y: clampedTop,
            width: downWidth,
            height: rowHeight,
            color: downColor,
          })
        }
        if (upWidth > 0) {
          commands.push({
            kind: 'rect',
            x: trackLeft + downWidth,
            y: clampedTop,
            width: upWidth,
            height: rowHeight,
            color: upColor,
          })
        }
      }

      // 3. 价值区边界价签
      if (vaVisible) {
        const vahYLabel = clampTextY(vaTop + 9, paneHeight)
        const valYLabel = clampTextY(vaBottom - 9, paneHeight)
        commands.push({
          kind: 'text',
          text: `VAH ${formatLegendPrice(snapshot.vah)}`,
          x: left + LABEL_INSET,
          y: vahYLabel,
          font: LABEL_FONT,
          color: colors.text.secondary,
          align: 'left',
          baseline: 'middle',
        })
        commands.push({
          kind: 'text',
          text: `VAL ${formatLegendPrice(snapshot.val)}`,
          x: left + LABEL_INSET,
          y: valYLabel,
          font: LABEL_FONT,
          color: colors.text.secondary,
          align: 'left',
          baseline: 'middle',
        })
      }

      // 4. POC 控制线及价签
      const pocY = axis.priceToY(snapshot.poc)
      if (pocY >= 0 && pocY <= paneHeight) {
        commands.push({
          kind: 'stroke',
          paths: [
            [
              { x: left, y: pocY },
              { x: right, y: pocY },
            ],
          ],
          color: profileColors.pointOfControl,
          width: 1.5,
        })
        const pocTag = `${mode.toUpperCase()} POC ${formatLegendPrice(snapshot.poc)}`
        const tagWidth = Math.min(overlayWidth - LABEL_INSET * 2, estimateTextWidth(pocTag))
        const tagY = clampTextY(pocY - TAG_HEIGHT / 2 - 2, paneHeight)
        if (mode !== 'tpo') {
          commands.push({
            kind: 'rect',
            x: left,
            y: tagY - TAG_HEIGHT / 2,
            width: Math.min(overlayWidth, tagWidth + LABEL_INSET * 2),
            height: TAG_HEIGHT,
            color: profileColors.boxBackground,
          })
        }
        commands.push({
          kind: 'text',
          text: pocTag,
          x: left + LABEL_INSET,
          y: tagY,
          font: LABEL_FONT,
          color: colors.foreground,
          align: 'left',
          baseline: 'middle',
          maxWidth: Math.max(1, tagWidth),
        })
      }

      submitPrimitives(context, commands, dpr)
    },
    dispose() {
      cache = null
    },
  }
}

/** 限制标签中心 Y，避免贴边文字被 Pane 裁掉。 */
function clampTextY(y: number, paneHeight: number): number {
  const half = TAG_HEIGHT / 2
  return Math.max(half, Math.min(paneHeight - half, y))
}

/** 无测量上下文时按 11px 等宽数字估算标签宽度，用于 POC 价签底板。 */
function estimateTextWidth(text: string): number {
  return text.length * 6.4 + 6
}
