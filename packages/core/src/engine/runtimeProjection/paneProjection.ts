import { GENERIC_ERROR_CODES, KLineChartError } from '../../errors.js'
import { createChartAxisLayout } from '../axisLayout/impl/chartAxisLayout.js'
import type { ChartPaneLayout } from '../pane/index.js'
import type { PaneGeometry } from '../pane/types.js'
import type { PaneStateModule } from '../state/paneState.js'
import type { RuntimeProjectionSnapshot } from './types.js'

/** 将同一份窗格和轴配置提交给渲染器与宿主。 */
export class PaneProjection {
  constructor(
    private readonly layout: ChartPaneLayout,
    private readonly state: PaneStateModule,
    private readonly getBottomAxisHeight: () => number,
    private readonly getLeftWidth: () => number,
    private readonly getRightWidth: () => number,
  ) {}

  configureAxes(snapshot: RuntimeProjectionSnapshot): void {
    for (const renderer of this.layout.getPaneRenderers()) {
      const pane = renderer.getPane()
      const axes = snapshot.axes.get(pane.id)
      if (!axes)
        throw new KLineChartError(GENERIC_ERROR_CODES.INVALID_STATE, `Pane ${pane.id} 缺少轴投影`)
      for (const spec of axes) {
        const axis = pane.axis(spec.axisId)
        const scale = spec.config.scale
        if (scale.type === 'percent' && scale.base.mode === 'manual')
          axis.setBasePrice(scale.base.value)
        if (axis.getScaleType() !== scale.type) axis.setScaleType(scale.type)
      }
    }
  }

  publish(): void {
    const geometry: ReadonlyArray<PaneGeometry> = this.layout
      .getPaneRenderers()
      .flatMap((renderer) => {
        const pane = renderer.getPane()
        if (pane.height <= 0) return []
        return [
          {
            id: pane.id,
            top: pane.top,
            height: pane.height,
            leftAxisWidth: pane.leftAxisWidth,
            rightAxisWidth: pane.rightAxisWidth,
            axisColumns: pane.axisColumns.map((column) => ({ ...column })),
          },
        ]
      })
    const axisLayout = createChartAxisLayout(
      geometry,
      this.getBottomAxisHeight(),
      this.getLeftWidth(),
      this.getRightWidth(),
    )
    this.state.actions.setGeometry(geometry, axisLayout)
  }
}
