/**
 * ChartZoomController 测试夹具：组装真实 viewport / options 状态，不触碰 DOM。
 *
 * 用例只声明 DPR、周期、数据量与缩放档位差异；其余参数取固定基准。
 */
import { createOptionsState } from '../../../state/optionsState'
import { createViewportState } from '../../../state/viewportState'
import { ChartZoomController } from '../../chartZoomController'
import { createViewportStateDeps } from './viewportFixture'

/** 控制器夹具入参；缺省值与旧用例的固定基准一致。 */
export interface ZoomControllerFixtureOverrides {
  dpr?: number
  period?: string
  dataLength?: number
  width?: number
  initialZoomLevel?: number
  zoomLevelCount?: number
  minKWidth?: number
  maxKWidth?: number
}

/** 组装真实 viewportState / optionsState 与控制器。 */
export function createZoomControllerFixture(overrides: ZoomControllerFixtureOverrides = {}) {
  const {
    dpr = 1,
    period = 'D',
    dataLength = 10,
    width = 1000,
    initialZoomLevel = 3,
    zoomLevelCount = 6,
    minKWidth = 3,
    maxKWidth = 21,
  } = overrides

  const viewport = createViewportState(
    createViewportStateDeps({
      dataLength,
      period,
      initialZoomLevel,
      zoomLevelCount,
      minKWidth,
      maxKWidth,
    }),
  )
  viewport.commands.observeMeasurement({ width, height: 500, preciseDpr: dpr })

  const options = createOptionsState({
    yPaddingPx: 20,
    rightAxisWidth: 0,
    leftAxisWidth: 0,
    bottomAxisHeight: 24,
    minKWidth,
    maxKWidth,
    priceLabelWidth: 60,
    panes: [],
    zoomLevelCount,
    initialZoomLevel,
  })

  const controller = new ChartZoomController({ viewport, options, onChange: () => {} })
  return { viewport, controller }
}
