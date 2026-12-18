/**
 * 绘图文字度量：全模块唯一宽度与字体声明来源。
 *
 * 有 Canvas 时按与渲染相同的字体串实测，无 DOM 时用同一字符宽度规则估算；
 * 形状布局、命中热区与绘制都走这里，不在各处维护第二份估算。
 */

import type { DrawingTextMeasure, DrawingTextStyle } from '../types.js'

let measureContext: CanvasRenderingContext2D | null | undefined

/** 命中/布局侧的文字测量上下文；没有 DOM 时返回 null。 */
function context(): CanvasRenderingContext2D | null {
  if (measureContext === undefined) {
    measureContext =
      typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
  }
  return measureContext
}

/**
 * 绘图字体串：与 Canvas 文字渲染共用同一组装规则。
 *
 * @param fontSize 字号（px）
 * @param style 粗体 / 斜体开关
 * @returns CSS font 简写
 */
export function drawingTextFont(fontSize: number, style?: DrawingTextStyle): string {
  return `${style?.italic === true ? 'italic ' : ''}${style?.bold === true ? '600 ' : ''}${fontSize}px sans-serif`
}

/** 无 Canvas 时的单行宽度：中日韩字符按一个字号宽，其余按 0.65 个字号宽。 */
function estimateLineWidth(text: string, fontSize: number): number {
  return [...text].reduce((sum, char) => sum + fontSize * (char.charCodeAt(0) > 255 ? 1 : 0.65), 0)
}

/**
 * 测量单行文字宽度。
 *
 * @param text 文字内容
 * @param fontSize 字号（px）
 * @param style 粗体 / 斜体开关
 * @returns 宽度（px）
 */
export const measureDrawingText: DrawingTextMeasure = (text, fontSize, style) => {
  const ctx = context()
  if (!ctx) return estimateLineWidth(text, fontSize)
  ctx.font = drawingTextFont(fontSize, style)
  return ctx.measureText(text).width
}
