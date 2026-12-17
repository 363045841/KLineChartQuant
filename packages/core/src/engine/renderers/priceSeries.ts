/** 品种行情的唯一组装入口：一个业务对象，多种画法和附属显示，共用所属 Pane。 */
import type { FootprintRenderState } from '@/components/footprint/types.js'
import { bindRenderAxis } from '@/foundation/geometry/axisBinding.js'
import {
  type BoundRenderContext,
  RENDERER_PRIORITY,
  type RenderContext,
} from '@/foundation/plugin/index.js'
import { ChartDataViewId } from '@/foundation/types/chartView.js'
import type { DrawListLayer, Layer, RenderObjectDescriptor } from '@/rendering/scene/types.js'
import { priceAxisId } from '../pane/axisGroups.js'
import { createCandlePainter } from './candle.js'
import { createComparisonLineLayer } from './comparisonLine.js'
import { createExtremaMarkersLayer } from './extremaMarkers.js'
import { createFootprintLayer } from './footprint.js'
import { createLastPriceLineLayer } from './lastPrice.js'
import { createMarketProfileOverlayLayer } from './marketProfileOverlay.js'
import { CANDLE_LAYER_ID } from './rendererIds.js'
import { createTimeSharePainter } from './timeShareRendering/impl/createTimeSharePainter.js'

/** 主层身份不随视图或形态变化；切换画法不会改变对象树入口。 */
export function createPriceSeriesLayer(
  paneId: string,
  object?: RenderObjectDescriptor,
): DrawListLayer<RenderContext> {
  const candles = createCandlePainter()
  const timeShare = createTimeSharePainter()
  return {
    id: CANDLE_LAYER_ID,
    kind: 'draw-list',
    role: 'content',
    pane: paneId,
    z: RENDERER_PRIORITY.MAIN,
    visible: true,
    object,
    paint(context) {
      const bound = bindRenderAxis(context, priceAxisId(paneId))
      if (context.dataView === ChartDataViewId.KLine) candles.paint(bound)
      else timeShare.paint(bound)
    },
    dispose() {
      candles.dispose()
      timeShare.dispose()
    },
  }
}

/** 所有内部层只在这里登记；领域管理器统一迁移、显隐和释放整组。 */
export function createPriceSeriesLayers(
  paneId: string,
  object: RenderObjectDescriptor,
  readFootprint: () => FootprintRenderState | null,
): ReadonlyArray<Layer<RenderContext>> {
  // 附属层只处理价格序列绑定后的上下文；绑定在这里统一完成，层内不再猜轴。
  const boundLayers: ReadonlyArray<Layer<BoundRenderContext>> = [
    createMarketProfileOverlayLayer(paneId),
    createFootprintLayer(readFootprint, paneId),
    createComparisonLineLayer(paneId),
    createLastPriceLineLayer(paneId),
    createExtremaMarkersLayer(paneId),
  ]
  return [
    createPriceSeriesLayer(paneId, object),
    ...boundLayers.map(
      (layer): Layer<RenderContext> => ({
        ...layer,
        paint: (context) => layer.paint(bindRenderAxis(context, priceAxisId(paneId))),
      }),
    ),
  ]
}
