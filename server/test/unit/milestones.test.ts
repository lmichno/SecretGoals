import { describe, expect, it } from 'vitest'
import { addDays } from '../../src/domain/days.js'
import { newMilestones, type StatsEntry, type StatsGoal } from '../../src/domain/goalStats.js'

const TODAY = '2026-12-03'
const d = (n: number) => addDays(TODAY, n)

const daily: StatsGoal = {
  type: 'daily_streak',
  targetValue: null,
  targetDate: null,
  status: 'active',
  createdAt: new Date('2026-06-01T10:00:00Z'),
}
const amount: StatsGoal = { ...daily, type: 'amount', targetValue: 8000 }
const weekly: StatsGoal = { ...daily, type: 'weekly_count', targetValue: 3 }

const done = (day: string): StatsEntry => ({ day, kind: 'done', value: 1 })
const deposit = (day: string, value: number): StatsEntry => ({ day, kind: 'deposit', value })
const session = (day: string): StatsEntry => ({ day, kind: 'session', value: 1 })
const doneDays = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => done(d(from + i)))

describe('newMilestones: seria dzienna', () => {
  it('siódmy kolejny dzień daje streak_7', () => {
    expect(newMilestones(daily, doneDays(-6, -1), done(TODAY), TODAY)).toEqual(['streak_7'])
  })

  it('luka do uzupełnienia nie łączy serii, próg wpada dopiero po uzupełnieniu', () => {
    const before = doneDays(-7, -2)
    expect(newMilestones(daily, before, done(TODAY), TODAY)).toEqual([])
    expect(newMilestones(daily, [...before, done(TODAY)], done(d(-1)), TODAY)).toEqual(['streak_7'])
  })

  it('połączenie serii 10 i 12 jednym dniem daje tylko streak_21', () => {
    const before = [...doneDays(-30, -21), ...doneDays(-19, -8)]
    expect(newMilestones(daily, before, done(d(-20)), TODAY)).toEqual(['streak_21'])
  })

  it('potknięcie nie daje kamienia milowego', () => {
    expect(
      newMilestones(daily, doneDays(-6, -1), { day: TODAY, kind: 'slip', value: 1 }, TODAY)
    ).toEqual([])
  })

  it('po potknięciu 7 dni można zdobyć znowu', () => {
    const before = [
      ...doneDays(-20, -11),
      { day: d(-10), kind: 'slip' as const, value: 1 },
      ...doneDays(-6, -1),
    ]
    expect(newMilestones(daily, before, done(TODAY), TODAY)).toEqual(['streak_7'])
  })
})

describe('newMilestones: cel kwotowy', () => {
  it('przekroczenie 25% daje amount_25', () => {
    expect(newMilestones(amount, [deposit(d(-1), 1500)], deposit(TODAY, 600), TODAY)).toEqual([
      'amount_25',
    ])
  })

  it('cała kwota naraz daje wszystkie progi i ukończenie', () => {
    expect(newMilestones(amount, [], deposit(TODAY, 8000), TODAY)).toEqual([
      'amount_25',
      'amount_50',
      'amount_75',
      'completed',
    ])
  })

  it('wpłata poniżej progu nic nie daje', () => {
    expect(newMilestones(amount, [deposit(d(-1), 100)], deposit(TODAY, 100), TODAY)).toEqual([])
  })

  it('grosze: trzecia wpłata 0,10 zł kończy cel 0,30 zł', () => {
    const small = { ...amount, targetValue: 0.3 }
    const before = [deposit(d(-1), 0.1), deposit(d(-1), 0.1)]
    expect(newMilestones(small, before, deposit(TODAY, 0.1), TODAY)).toContain('completed')
  })
})

describe('newMilestones: licznik tygodniowy', () => {
  it('czwarty zaliczony tydzień z rzędu daje weeks_4', () => {
    // trzy poprzednie tygodnie po 3 treningi, w bieżącym (od 30.11) dwa i trzeci teraz
    const past = [1, 2, 3].flatMap((w) =>
      [0, 1, 2].map((k) => session(addDays('2026-11-30', -7 * w + k)))
    )
    const before = [...past, session('2026-11-30'), session('2026-12-01')]
    expect(newMilestones(weekly, before, session(TODAY), TODAY)).toEqual(['weeks_4'])
  })

  it('trening, który nie zalicza tygodnia, nic nie daje', () => {
    expect(newMilestones(weekly, [], session(TODAY), TODAY)).toEqual([])
  })
})
