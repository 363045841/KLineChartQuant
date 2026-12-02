/** 价格警报。条件与参考线使用同一份目标价，时段只限制事件。 */
defineAlert({
  version: 2,
  name: 'PriceAlert',
  title: '价格警报',
  frequency: 'once',
  onBar() {
    const kind = input.string('price', { options: ['price', 'channel', 'change'] })
    const priceCondition = input.string('上穿', { options: ['穿越', '上穿', '下穿', '大于', '小于'] })
    const channelCondition = input.string('进入通道', {
      options: ['进入通道', '离开通道', '在通道内', '在通道外'],
    })
    const changeCondition = input.string('上涨', { options: ['上涨', '下跌'] })
    const price = input.float(100, { title: '价格', step: 0.01 })
    const lower = input.float(95, { title: '下沿', step: 0.01 })
    const upper = input.float(105, { title: '上沿', step: 0.01 })
    const percent = input.float(1, { title: '百分比', min: 0.01, step: 0.01 })
    const bars = input.int(1, { title: 'K 线根数', min: 1, max: 499 })
    const activeSession = input.string('始终', {
      title: '生效时段', options: ['始终', '仅在交易时段内', '自定义时段'],
    })
    const customSession = input.session('0930-1600', { title: '自定义时段' })

    if (!barstate.isLast && !barstate.isRealtime) return

    const current = close[0]
    const previous = barstate.prevPrice ?? close[1]
    let condition: string
    let level: number | undefined
    let matched = false
    if (kind === 'channel') {
      if (lower >= upper) throw new RangeError('通道下沿必须低于上沿')
      condition = channelCondition
      alert.line(plot.Line(upper, 'upper', { label: condition }), {
        input: 'upper', basePrice: 0, pricePerUnit: 1, minExclusive: lower,
      })
      alert.line(plot.Line(lower, 'lower', { label: condition }), {
        input: 'lower', basePrice: 0, pricePerUnit: 1, maxExclusive: upper,
      })
      const inside = current >= lower && current <= upper
      const wasInside = previous >= lower && previous <= upper
      switch (condition) {
        case '进入通道': matched = Number.isFinite(previous) && !wasInside && inside; break
        case '离开通道': matched = wasInside && !inside; break
        case '在通道内': matched = inside; break
        case '在通道外': matched = !inside; break
      }
    } else if (kind === 'change') {
      const baseline = close[bars]
      if (!(baseline > 0)) return
      condition = changeCondition
      const rise = condition === '上涨'
      const pricePerUnit = (rise ? baseline : -baseline) / 100
      const target = baseline + pricePerUnit * percent
      alert.line(plot.Line(target, 'target', { label: condition }), {
        input: 'percent', basePrice: baseline, pricePerUnit,
      })
      level = target
      matched = rise ? current >= target : current <= target
    } else {
      condition = priceCondition
      alert.line(plot.Line(price, 'target', { label: condition }), {
        input: 'price', basePrice: 0, pricePerUnit: 1,
      })
      level = price
      const crossedUp = previous < price && current >= price
      const crossedDown = previous > price && current <= price
      switch (condition) {
        case '穿越': matched = crossedUp || crossedDown; break
        case '上穿': matched = crossedUp; break
        case '下穿': matched = crossedDown; break
        case '大于': matched = current > price; break
        case '小于': matched = current < price; break
      }
    }

    if (!matched) return
    if (activeSession === '仅在交易时段内' && !session.includesEvent()) return
    if (activeSession === '自定义时段' && !session.includesEvent(customSession)) return
    alert(
      `${condition} ${current}`,
      level === undefined ? { condition } : { condition, level },
    )
  },
})
