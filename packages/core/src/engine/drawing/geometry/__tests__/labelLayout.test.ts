/** 验证绘图文字摆放：线段法线偏移、点标签垂直偏移、框内文字与层级文字定位。 */
import { describe, expect, it, vi } from 'vitest'

import type { Point } from '@/foundation/geometry/index.js'

import {
  ANCHOR_COORDINATE_GAP,
  type AnchorCoordinateLayout,
  type CoordinateLayoutBounds,
  FIB_LABEL_GAP,
  LINE_LABEL_NORMAL_OFFSET,
  measureTextBlock,
  resolveAnchorCoordinateLayout,
  resolveFibLabelLayout,
  resolveLineLabelLayout,
  resolvePointLabelLayout,
  resolveRectLabelLayout,
  TEXT_LINE_HEIGHT_RATIO,
  type TextBlockSize,
} from '../impl/labelLayout'

describe('resolveLineLabelLayout', () => {
  it('offsets the center anchor along the upper normal of a horizontal segment', () => {
    expect(resolveLineLabelLayout({ x: 0, y: 100 }, { x: 200, y: 100 }, 'center')).toEqual({
      x: 100,
      y: 100 - LINE_LABEL_NORMAL_OFFSET,
      rotation: 0,
      align: 'center',
    })
  })

  it('keeps endpoints unmoved and aligns outward for start and end', () => {
    expect(resolveLineLabelLayout({ x: 0, y: 100 }, { x: 200, y: 100 }, 'start')).toMatchObject({
      x: 0,
      align: 'left',
    })
    expect(resolveLineLabelLayout({ x: 0, y: 100 }, { x: 200, y: 100 }, 'end')).toMatchObject({
      x: 200,
      align: 'right',
    })
  })

  it('normalizes a right-to-left segment to a readable rotation', () => {
    expect(resolveLineLabelLayout({ x: 200, y: 0 }, { x: 0, y: 0 }, 'center').rotation).toBe(0)
  })

  it('defaults an undefined position to the center anchor', () => {
    expect(resolveLineLabelLayout({ x: 0, y: 0 }, { x: 10, y: 0 }, undefined)).toMatchObject({
      x: 5,
      align: 'center',
    })
  })
})

describe('resolvePointLabelLayout', () => {
  const anchor = { x: 20, y: 100 }

  it.each([
    {
      label: 'no offset',
      text: { align: 'left' as const, verticalAlign: 'top' as const },
      expected: { point: { x: 20, y: 100 }, align: 'left', baseline: 'top' },
    },
    {
      label: 'an upward offset',
      text: { align: 'center' as const, verticalAlign: 'middle' as const, offsetY: 8 },
      expected: { point: { x: 20, y: 92 }, align: 'center', baseline: 'middle' },
    },
    {
      label: 'a downward offset',
      text: { align: 'center' as const, verticalAlign: 'middle' as const, offsetY: -6 },
      expected: { point: { x: 20, y: 106 }, align: 'center', baseline: 'middle' },
    },
  ])('places the text with $label', ({ text, expected }) => {
    expect(resolvePointLabelLayout(anchor, text)).toEqual(expected)
  })
})

describe('resolveRectLabelLayout', () => {
  const topLeft = { x: 10, y: 20 }
  const topRight = { x: 110, y: 20 }
  const bottomLeft = { x: 10, y: 80 }

  it.each([
    {
      label: 'centered with an upward offset',
      text: { align: 'center' as const, verticalAlign: 'middle' as const, offsetY: 5 },
      point: { x: 60, y: 45 },
    },
    {
      label: 'at the top-left corner',
      text: { align: 'left' as const, verticalAlign: 'top' as const },
      point: { x: 10, y: 20 },
    },
    {
      label: 'at the bottom-right corner',
      text: { align: 'right' as const, verticalAlign: 'bottom' as const },
      point: { x: 110, y: 80 },
    },
  ])('places the text $label', ({ text, point }) => {
    expect(resolveRectLabelLayout(topLeft, topRight, bottomLeft, text)).toMatchObject({
      point,
      align: text.align,
      baseline: text.verticalAlign,
    })
  })
})

describe('resolveFibLabelLayout', () => {
  it.each([
    ['left', 100, 'left'],
    ['right', 300, 'right'],
  ] as const)('places the level text above the %s end', (side, x, align) => {
    expect(resolveFibLabelLayout(100, 300, 50, side)).toEqual({
      point: { x, y: 50 - FIB_LABEL_GAP },
      baseline: 'bottom',
      align,
    })
  })
})

describe('resolveAnchorCoordinateLayout', () => {
  const bounds: CoordinateLayoutBounds = { plotWidth: 400, paneHeight: 300 }
  const cases: ReadonlyArray<{
    label: string
    anchor: Point
    size: TextBlockSize
    expected: AnchorCoordinateLayout
  }> = [
    {
      label: '贴锚点右下',
      anchor: { x: 100, y: 100 },
      size: { width: 80, height: 24 },
      expected: {
        point: { x: 100 + ANCHOR_COORDINATE_GAP, y: 100 + ANCHOR_COORDINATE_GAP },
        align: 'left',
        baseline: 'top',
      },
    },
    {
      label: '贴右边界时翻到锚点左侧',
      anchor: { x: 380, y: 100 },
      size: { width: 80, height: 24 },
      expected: {
        point: { x: 380 - ANCHOR_COORDINATE_GAP, y: 100 + ANCHOR_COORDINATE_GAP },
        align: 'right',
        baseline: 'top',
      },
    },
    {
      label: '贴下边界时翻到锚点上方',
      anchor: { x: 100, y: 290 },
      size: { width: 80, height: 24 },
      expected: {
        point: { x: 100 + ANCHOR_COORDINATE_GAP, y: 290 - ANCHOR_COORDINATE_GAP },
        align: 'left',
        baseline: 'bottom',
      },
    },
    {
      label: '文字超宽时把左边缘压到 0',
      anchor: { x: 380, y: 100 },
      size: { width: 600, height: 24 },
      expected: {
        point: { x: 600, y: 100 + ANCHOR_COORDINATE_GAP },
        align: 'right',
        baseline: 'top',
      },
    },
    {
      label: '右下同时越界时双向翻向',
      anchor: { x: 380, y: 290 },
      size: { width: 80, height: 24 },
      expected: {
        point: { x: 380 - ANCHOR_COORDINATE_GAP, y: 290 - ANCHOR_COORDINATE_GAP },
        align: 'right',
        baseline: 'bottom',
      },
    },
  ]

  it.each(cases)('$label', ({ anchor, size, expected }) => {
    expect(resolveAnchorCoordinateLayout(anchor, size, bounds)).toEqual(expected)
  })
})

describe('measureTextBlock', () => {
  it('uses the projection measure for each line and the shared ratio for height', () => {
    const measure = vi.fn((line: string, fontSize: number, style?: { bold?: boolean }) =>
      line.length * fontSize * (style?.bold === true ? 1 : 0.5),
    )
    const block = measureTextBlock(measure, ['abcd', 'xy'], 10, { bold: true })
    expect(block).toEqual({
      width: 40,
      height: 2 * 10 * TEXT_LINE_HEIGHT_RATIO,
    })
    expect(measure).toHaveBeenCalledTimes(2)
    expect(measure).toHaveBeenNthCalledWith(1, 'abcd', 10, { bold: true })
    expect(measure).toHaveBeenNthCalledWith(2, 'xy', 10, { bold: true })
  })
})
