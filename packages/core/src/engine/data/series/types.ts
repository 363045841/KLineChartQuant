/** 已就绪行情与脚本计算共用的会话身份契约。 */

import type { BarsSelection } from '@/data/buffer/seriesSelection.js'
import type { InstrumentDescriptor } from '@/data/provider/types.js'

/** 脚本计算需要的最小行情身份；能力位不参与时间与投影换算。 */
export interface ScriptMarketIdentity {
  readonly selection: BarsSelection
  readonly instrument: InstrumentDescriptor
}
