/** 独立图表级 Canvas2D 十字线表面，浏览器直接合成到 pane 画布之上。 */

import { primitiveSink } from '@/rendering/primitives/impl/paint.js'
import type { PaintPrimitive } from '@/rendering/primitives/types.js'
import { GENERIC_ERROR_CODES, KLineChartError } from '../../../../errors.js'
import { alignToPhysicalPixelCenter } from '../../../../foundation/utils/pixelAlign.js'
import type { CrosshairOverlayFrame } from '../types.js'

const CROSSHAIR_CANVAS_CLASS = 'crosshair-canvas'
const CANVAS_TAG = 'canvas'
const CANVAS_CONTEXT = '2d'
const CANVAS_CONTEXT_ERROR = '十字线画布初始化失败'
const OVERLAY_STYLE =
  'position:absolute;left:0;top:0;pointer-events:none;background:transparent;z-index:3'
const LINE_CAP = 'butt'
const DASH_PATTERN = [4, 4]
const CENTER_GAP = 2

/** 已挂载的十字线表面与其 2D 上下文。 */
interface CrosshairSurface {
  readonly canvas: HTMLCanvasElement
  readonly ctx: CanvasRenderingContext2D
}

export class CrosshairOverlay {
  private readonly host: HTMLElement
  private surface: CrosshairSurface | null = null

  /** 记录挂载宿主；表面在十字线首次出现时创建，由当前图表实例独占其生命周期。 */
  constructor(host: HTMLElement) {
    this.host = host
  }

  /** 创建覆盖整个绘图区的表面并挂到宿主。 */
  private createSurface(): CrosshairSurface {
    const canvas = this.host.ownerDocument.createElement(CANVAS_TAG)
    canvas.className = CROSSHAIR_CANVAS_CLASS
    canvas.style.cssText = OVERLAY_STYLE
    const ctx = canvas.getContext(CANVAS_CONTEXT)
    if (!ctx) throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_STATE, CANVAS_CONTEXT_ERROR)
    this.host.appendChild(canvas)
    return { canvas, ctx }
  }

  /** 每帧按引擎视口同步物理尺寸并重新绘制，隐藏十字线时同样清除旧像素。 */
  paint(frame: CrosshairOverlayFrame): void {
    const { pos, lockedX } = frame
    // 锁定竖线与鼠标十字线是两条独立输入：鼠标离开后锁定竖线仍需保留。
    if (!pos && lockedX === null) {
      this.dispose()
      return
    }
    this.surface ??= this.createSurface()
    const { canvas, ctx } = this.surface
    const { plotWidth, plotHeight, dpr } = frame.viewport
    const width = Math.max(0, Math.round(plotWidth * dpr))
    const height = Math.max(0, Math.round(plotHeight * dpr))
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    canvas.style.width = `${plotWidth}px`
    canvas.style.height = `${plotHeight}px`
    this.clear()
    if (width === 0 || height === 0) return

    const { activePane, price } = frame
    // 先在 chart 坐标中确定价格交点，再只对齐一次，避免各 pane 分别舍入导致相位偏差。
    const activeAxis =
      activePane && activePane.primaryAxisId !== null
        ? activePane.axis(activePane.primaryAxisId)
        : null
    const globalY =
      pos && activePane && activeAxis && price !== null
        ? activePane.top + activeAxis.priceToY(price)
        : (pos?.y ?? null)
    // 锁定后鼠标侧竖线不再跟随，只保留锁定位置这一条。
    const verticalX = lockedX ?? pos?.x ?? null
    const ix = verticalX === null ? null : alignToPhysicalPixelCenter(verticalX, dpr)
    const iy = globalY === null ? null : alignToPhysicalPixelCenter(globalY, dpr)
    // 四向各留出至少 2 个逻辑像素，按整物理像素偏移以保持起点清晰。
    const gap = Math.ceil(CENTER_GAP * dpr) / dpr
    ctx.save()
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    const commands: PaintPrimitive[] = []

    /** 独立路径从中央空隙外向外描边，使四个方向的 dash 对称展开。 */
    const strokeRay = (startX: number, startY: number, endX: number, endY: number): void => {
      commands.push({
        kind: 'stroke',
        paths: [
          [
            { x: startX, y: startY },
            { x: endX, y: endY },
          ],
        ],
        color: frame.color,
        width: 1 / dpr,
        cap: LINE_CAP,
        dash: DASH_PATTERN,
      })
    }

    // 整条纵线只画一次，pane 分隔区域同样连续；没有鼠标水平线时直接贯满。
    if (ix !== null) {
      if (iy === null) {
        strokeRay(ix, 0, ix, plotHeight)
      } else {
        if (iy - gap > 0) strokeRay(ix, iy - gap, ix, 0)
        if (iy + gap < plotHeight) strokeRay(ix, iy + gap, ix, plotHeight)
      }
    }
    primitiveSink()(ctx, commands, dpr)
    commands.length = 0
    // 水平线仍局限于活跃 pane，价格移出该 pane 时不画到相邻副图。
    if (pos && activePane && ix !== null && iy !== null) {
      ctx.beginPath()
      ctx.rect(0, activePane.top, plotWidth, activePane.height)
      ctx.clip()
      if (ix - gap > 0) strokeRay(ix - gap, iy, 0, iy)
      if (ix + gap < plotWidth) strokeRay(ix + gap, iy, plotWidth, iy)
      primitiveSink()(ctx, commands, dpr)
    }
    ctx.restore()
  }

  /** 使用物理像素清空整张表面，不依赖上一帧的坐标变换。 */
  clear(): void {
    if (!this.surface) return
    const { canvas, ctx } = this.surface
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, canvas.width, canvas.height)
  }

  /** 移除实例拥有的表面，释放 Canvas 像素缓冲。 */
  dispose(): void {
    if (!this.surface) return
    const { canvas } = this.surface
    canvas.remove()
    canvas.width = 0
    canvas.height = 0
    this.surface = null
  }
}
