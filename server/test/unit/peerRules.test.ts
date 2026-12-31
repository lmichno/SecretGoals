import { describe, expect, it } from 'vitest'
import { pickPeer } from '../../src/domain/peerRules.js'

const goal = { id: 'moj-cel', type: 'daily_streak' }
const daily = Array.from({ length: 10 }, (_, i) => ({ id: `d${i}`, type: 'daily_streak' }))

describe('pickPeer (ADR-012)', () => {
  it('bez kandydatów zwraca null', () => {
    expect(pickPeer(goal, [], '2026-12-31')).toBeNull()
  })

  it('woli cel tego samego typu', () => {
    const candidates = [
      ...Array.from({ length: 10 }, (_, i) => ({ id: `a${i}`, type: 'amount' })),
      { id: 'ten-sam-typ', type: 'daily_streak' },
    ]
    expect(pickPeer(goal, candidates, '2026-12-31')?.id).toBe('ten-sam-typ')
  })

  it('bez celu tego samego typu bierze inny z kategorii', () => {
    expect(pickPeer(goal, [{ id: 'a', type: 'amount' }], '2026-12-31')?.id).toBe('a')
  })

  it('tego samego dnia wybór nie zależy od kolejności ani od odejścia innych kandydatów', () => {
    const picked = pickPeer(goal, daily, '2026-12-31')!
    const others = daily.filter((c) => c.id !== picked.id)

    expect(
      pickPeer(
        goal,
        daily.map((_, i) => daily.at(-1 - i)!),
        '2026-12-31'
      )
    ).toEqual(picked)
    expect(pickPeer(goal, [others[0]!, picked], '2026-12-31')).toEqual(picked)
  })

  it('w kolejnych dniach pokazuje różne osoby', () => {
    const days = Array.from({ length: 20 }, (_, i) => `2026-12-${i + 10}`)
    const picked = new Set(days.map((d) => pickPeer(goal, daily, d)!.id))
    expect(picked.size).toBeGreaterThan(1)
  })
})
