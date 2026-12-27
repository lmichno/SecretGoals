import { describe, expect, it } from 'vitest'
import { activityStart, buildActivity } from '../../src/domain/profileStats.js'

describe('mapa aktywności', () => {
  it('zaczyna się w poniedziałek sprzed 4 tygodni', () => {
    // 2026-12-27 to niedziela, 2026-12-28 poniedziałek
    expect(activityStart('2026-12-27')).toBe('2026-11-23')
    expect(activityStart('2026-12-28')).toBe('2026-11-30')
  })

  it('zlicza wpisy z dnia i kończy się na dziś', () => {
    const activity = buildActivity(['2026-12-01', '2026-12-01', '2026-12-30'], '2026-12-30')
    expect(activity).toHaveLength(31)
    expect(activity[0]).toEqual({ day: '2026-11-30', count: 0 })
    expect(activity[1]).toEqual({ day: '2026-12-01', count: 2 })
    expect(activity.at(-1)).toEqual({ day: '2026-12-30', count: 1 })
  })

  it('pomija wpisy spoza zakresu', () => {
    const activity = buildActivity(['2026-01-01'], '2026-12-27')
    expect(activity).toHaveLength(35)
    expect(activity.every((d) => d.count === 0)).toBe(true)
  })
})
