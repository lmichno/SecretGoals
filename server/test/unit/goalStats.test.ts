import { describe, expect, it } from 'vitest'
import { addDays } from '../../src/domain/days.js'
import { computeGoalStats, type StatsEntry, type StatsGoal } from '../../src/domain/goalStats.js'

const TODAY = '2026-12-03' // czwartek
const d = (n: number) => addDays(TODAY, n)

function goal(overrides: Partial<StatsGoal> = {}): StatsGoal {
  return {
    type: 'daily_streak',
    targetValue: null,
    targetDate: null,
    status: 'active',
    createdAt: new Date('2026-09-01T10:00:00Z'),
    ...overrides,
  }
}

const done = (day: string): StatsEntry => ({ day, kind: 'done', value: 1 })
const slip = (day: string): StatsEntry => ({ day, kind: 'slip', value: 1 })
const deposit = (day: string, value: number): StatsEntry => ({ day, kind: 'deposit', value })
const session = (day: string): StatsEntry => ({ day, kind: 'session', value: 1 })

describe('computeGoalStats: seria dzienna', () => {
  it('luka wczoraj nie przerywa serii, ale się do niej nie liczy, i trafia do uzupełnienia', () => {
    const entries = [-7, -6, -5, -4, -3, -2].map((n) => done(d(n))).concat(done(TODAY))
    const stats = computeGoalStats(goal(), entries, TODAY)
    expect(stats.currentStreak).toBe(7)
    expect(stats.daysToFill).toEqual([d(-1)])
    expect(stats.doneToday).toBe(true)
  })

  it('dzień bez wpisu starszy niż 2 dni kończy serię, stara zostaje w najdłuższej', () => {
    const old = [-10, -9, -8, -7, -6, -5, -4].map((n) => done(d(n)))
    const stats = computeGoalStats(goal(), [...old, done(d(-2)), done(d(-1))], TODAY)
    expect(stats.currentStreak).toBe(2)
    expect(stats.longestStreak).toBe(7)
    expect(stats.daysToFill).toEqual([])
    expect(stats.doneToday).toBe(false)
  })

  it('potknięcie zeruje serię', () => {
    const stats = computeGoalStats(
      goal(),
      [done(d(-3)), done(d(-2)), slip(d(-1)), done(TODAY)],
      TODAY
    )
    expect(stats.currentStreak).toBe(1)
    expect(stats.longestStreak).toBe(2)
  })

  it('cel utworzony dziś: seria 0 i brak pytania o wcześniejsze dni', () => {
    const stats = computeGoalStats(goal({ createdAt: new Date('2026-12-03T08:00:00Z') }), [], TODAY)
    expect(stats).toEqual({
      currentStreak: 0,
      longestStreak: 0,
      total: null,
      percent: null,
      thisWeekCount: null,
      doneToday: false,
      daysToFill: [],
      nextMilestone: { key: 'streak_7', at: 7 },
      deadlinePassed: false,
      supporters: 0,
    })
  })

  it('cel utworzony wczoraj pyta tylko o wczoraj', () => {
    const stats = computeGoalStats(goal({ createdAt: new Date('2026-12-02T08:00:00Z') }), [], TODAY)
    expect(stats.daysToFill).toEqual([d(-1)])
  })

  it('cel utworzony wieczorem w czasie polskim liczy się od tego dnia', () => {
    // 23:30 UTC 1 grudnia to już 2 grudnia w Warszawie
    const stats = computeGoalStats(goal({ createdAt: new Date('2026-12-01T23:30:00Z') }), [], TODAY)
    expect(stats.daysToFill).toEqual([d(-1)])
  })

  it('następny kamień milowy po bieżącej serii', () => {
    const entries = Array.from({ length: 8 }, (_, i) => done(d(-i)))
    expect(computeGoalStats(goal(), entries, TODAY).nextMilestone).toEqual({
      key: 'streak_21',
      at: 21,
    })
  })

  it('cel nieaktywny nie ma dni do uzupełnienia ani następnego progu', () => {
    const stats = computeGoalStats(goal({ status: 'completed' }), [done(d(-3))], TODAY)
    expect(stats.daysToFill).toEqual([])
    expect(stats.nextMilestone).toBeNull()
  })

  it('przekazuje liczbę kibiców', () => {
    expect(computeGoalStats(goal(), [], TODAY, 14).supporters).toBe(14)
  })
})

const amountGoal = (targetValue: number) => goal({ type: 'amount', targetValue })

describe('computeGoalStats: cel kwotowy', () => {
  it('trzy wpłaty po 0,10 zł dają dokładnie 100%', () => {
    const entries = [deposit(d(-2), 0.1), deposit(d(-1), 0.1), deposit(TODAY, 0.1)]
    const stats = computeGoalStats(amountGoal(0.3), entries, TODAY)
    expect(stats.total).toBe(0.3)
    expect(stats.percent).toBe(100)
    expect(stats.nextMilestone).toBeNull()
    expect(stats.currentStreak).toBeNull()
    expect(stats.daysToFill).toEqual([])
  })

  it('3200 z 8000 zł to 40%, następny próg 50% przy 4000 zł', () => {
    const entries = [800, 800, 800, 800].map((v, i) => deposit(d(-7 * i), v))
    const stats = computeGoalStats(amountGoal(8000), entries, TODAY)
    expect(stats.total).toBe(3200)
    expect(stats.percent).toBe(40)
    expect(stats.nextMilestone).toEqual({ key: 'amount_50', at: 4000 })
  })

  it('po 75% następnym progiem jest ukończenie', () => {
    const stats = computeGoalStats(amountGoal(100), [deposit(TODAY, 80)], TODAY)
    expect(stats.nextMilestone).toEqual({ key: 'completed', at: 100 })
  })
})

describe('computeGoalStats: licznik tygodniowy', () => {
  const weeklyGoal = goal({ type: 'weekly_count', targetValue: 3 })
  // Poniedziałki pięciu poprzednich tygodni: 23.11, 16.11, 9.11, 2.11, 26.10
  const pastWeeks = [1, 2, 3, 4, 5].flatMap((w) =>
    [0, 1, 2].map((k) => session(addDays('2026-11-30', -7 * w + k)))
  )

  it('bieżący tydzień niezaliczony nie przerywa serii', () => {
    const stats = computeGoalStats(weeklyGoal, [...pastWeeks, session(TODAY)], TODAY)
    expect(stats.currentStreak).toBe(5)
    expect(stats.thisWeekCount).toBe(1)
    expect(stats.nextMilestone).toEqual({ key: 'weeks_12', at: 12 })
  })

  it('bieżący tydzień zaliczony dolicza się do serii', () => {
    const thisWeek = ['2026-11-30', '2026-12-01', TODAY].map(session)
    const stats = computeGoalStats(weeklyGoal, [...pastWeeks, ...thisWeek], TODAY)
    expect(stats.currentStreak).toBe(6)
    expect(stats.longestStreak).toBe(6)
  })

  it('niezaliczony poprzedni tydzień kończy serię', () => {
    const withoutLastWeek = pastWeeks.filter((e) => e.day < '2026-11-23')
    const stats = computeGoalStats(weeklyGoal, withoutLastWeek, TODAY)
    expect(stats.currentStreak).toBe(0)
    expect(stats.longestStreak).toBe(4)
  })
})

describe('computeGoalStats: termin', () => {
  const yesterday = new Date(`${d(-1)}T00:00:00Z`)

  it('aktywny cel z terminem wczoraj ma minięty termin', () => {
    expect(computeGoalStats(goal({ targetDate: yesterday }), [], TODAY).deadlinePassed).toBe(true)
  })

  it('termin dziś jeszcze nie minął', () => {
    const today = new Date(`${TODAY}T00:00:00Z`)
    expect(computeGoalStats(goal({ targetDate: today }), [], TODAY).deadlinePassed).toBe(false)
  })

  it('cel kwotowy na 100% i cel ukończony nie mają minionego terminu', () => {
    const amount = goal({ type: 'amount', targetValue: 100, targetDate: yesterday })
    expect(computeGoalStats(amount, [deposit(d(-2), 100)], TODAY).deadlinePassed).toBe(false)
    expect(
      computeGoalStats(goal({ targetDate: yesterday, status: 'completed' }), [], TODAY)
        .deadlinePassed
    ).toBe(false)
  })
})
