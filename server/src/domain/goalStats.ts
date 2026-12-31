// Statystyki celu liczone z historii wpisów (ADR-011, ADR-019). Czyste funkcje: dostają wpisy
// i "dziś", więc łatwo je testować i ten sam wynik widzi każdy ekran.
import { addDays, dateToDay, todayInAppZone, weekStart, type Day } from './days.js'
import type { GoalStatus, GoalType } from './goalRules.js'
import {
  AMOUNT_MILESTONES_PERCENT,
  BACKFILL_DAYS,
  STREAK_MILESTONES,
  WEEK_MILESTONES,
  type EntryKind,
  type MilestoneKey,
} from './progressRules.js'

export interface StatsGoal {
  type: GoalType
  targetValue: number | null
  targetDate: Date | null
  status: GoalStatus
  createdAt: Date
}

export interface StatsEntry {
  day: Day
  kind: EntryKind
  value: number
}

export interface GoalStats {
  /** Dni (seria dzienna) albo tygodnie (licznik tygodniowy); null dla celu kwotowego */
  currentStreak: number | null
  longestStreak: number | null
  /** Suma wpłat w zł (cel kwotowy) */
  total: number | null
  percent: number | null
  /** Treningi w bieżącym tygodniu (licznik tygodniowy) */
  thisWeekCount: number | null
  doneToday: boolean
  /** Dni serii dziennej, które można jeszcze uzupełnić, rosnąco */
  daysToFill: Day[]
  nextMilestone: { key: MilestoneKey; at: number } | null
  deadlinePassed: boolean
  supporters: number
}

/** Złote na grosze, żeby sumy były dokładne */
export function toGrosze(zl: number): number {
  return Math.round(zl * 100)
}

/** Kwota w złotych zaokrąglona do pełnych groszy */
export function roundToGrosze(zl: number): number {
  return toGrosze(zl) / 100
}

export function sumGrosze(entries: StatsEntry[]): number {
  return entries.reduce((sum, e) => (e.kind === 'deposit' ? sum + toGrosze(e.value) : sum), 0)
}

/** Dzień utworzenia celu w czasie polskim */
function createdDay(goal: StatsGoal): Day {
  return todayInAppZone(goal.createdAt)
}

function entriesByDay(entries: StatsEntry[]): Map<Day, StatsEntry[]> {
  const map = new Map<Day, StatsEntry[]>()
  for (const e of entries) map.set(e.day, [...(map.get(e.day) ?? []), e])
  return map
}

/** Najdłuższy ciąg kolejnych elementów zbioru, gdzie następny to step(poprzedni) */
function longestRun(items: Set<Day>, prev: (d: Day) => Day, next: (d: Day) => Day): number {
  let best = 0
  for (const start of items) {
    if (items.has(prev(start))) continue
    let length = 1
    for (let d = next(start); items.has(d); d = next(d)) length++
    best = Math.max(best, length)
  }
  return best
}

/** Najdłuższy ciąg kolejnych dni z "done" (bez luk) */
export function longestDoneRun(entries: StatsEntry[]): number {
  const days = new Set(entries.filter((e) => e.kind === 'done').map((e) => e.day))
  return longestRun(
    days,
    (d) => addDays(d, -1),
    (d) => addDays(d, 1)
  )
}

/** Bieżąca seria dzienna: luki do uzupełnienia nie przerywają serii, ale się nie liczą */
export function currentDailyStreak(goal: StatsGoal, entries: StatsEntry[], today: Day): number {
  const byDay = entriesByDay(entries)
  const first = createdDay(goal)
  const oldestFillable = addDays(today, -BACKFILL_DAYS)
  let streak = 0
  for (let day = today; day >= first; day = addDays(day, -1)) {
    const kinds = (byDay.get(day) ?? []).map((e) => e.kind)
    if (kinds.includes('slip')) break
    if (kinds.includes('done')) {
      streak++
      continue
    }
    if (day >= oldestFillable) continue
    break
  }
  return streak
}

function sessionsInWeek(byWeek: Map<Day, number>, monday: Day): number {
  return byWeek.get(monday) ?? 0
}

function sessionsByWeek(entries: StatsEntry[]): Map<Day, number> {
  const map = new Map<Day, number>()
  for (const e of entries) {
    if (e.kind !== 'session') continue
    const monday = weekStart(e.day)
    map.set(monday, (map.get(monday) ?? 0) + 1)
  }
  return map
}

/** Bieżąca seria tygodni z celem: niezaliczony bieżący tydzień jeszcze jej nie przerywa */
export function currentWeekStreak(goal: StatsGoal, entries: StatsEntry[], today: Day): number {
  const target = goal.targetValue ?? 1
  const byWeek = sessionsByWeek(entries)
  const firstWeek = weekStart(createdDay(goal))
  const thisWeek = weekStart(today)
  let streak = sessionsInWeek(byWeek, thisWeek) >= target ? 1 : 0
  for (let monday = addDays(thisWeek, -7); monday >= firstWeek; monday = addDays(monday, -7)) {
    if (sessionsInWeek(byWeek, monday) < target) break
    streak++
  }
  return streak
}

export function longestWeekRun(goal: StatsGoal, entries: StatsEntry[]): number {
  const target = goal.targetValue ?? 1
  const weeks = new Set([...sessionsByWeek(entries)].filter(([, n]) => n >= target).map(([w]) => w))
  return longestRun(
    weeks,
    (w) => addDays(w, -7),
    (w) => addDays(w, 7)
  )
}

function nextThreshold(
  thresholds: readonly number[],
  value: number,
  key: (t: number) => MilestoneKey
): { key: MilestoneKey; at: number } | null {
  const next = thresholds.find((t) => t > value)
  return next === undefined ? null : { key: key(next), at: next }
}

export function computeGoalStats(
  goal: StatsGoal,
  entries: StatsEntry[],
  today: Day,
  supporters = 0
): GoalStats {
  const active = goal.status === 'active'
  const stats: GoalStats = {
    currentStreak: null,
    longestStreak: null,
    total: null,
    percent: null,
    thisWeekCount: null,
    doneToday: entries.some((e) => e.day === today),
    daysToFill: [],
    nextMilestone: null,
    deadlinePassed: false,
    supporters,
  }

  if (goal.type === 'daily_streak') {
    const current = currentDailyStreak(goal, entries, today)
    stats.currentStreak = current
    stats.longestStreak = Math.max(current, longestDoneRun(entries))
    if (active) {
      const first = createdDay(goal)
      const taken = new Set(entries.map((e) => e.day))
      for (let n = BACKFILL_DAYS; n >= 1; n--) {
        const day = addDays(today, -n)
        if (day >= first && !taken.has(day)) stats.daysToFill.push(day)
      }
      stats.nextMilestone = nextThreshold(STREAK_MILESTONES, current, (t) => `streak_${t}`)
    }
  }

  if (goal.type === 'weekly_count') {
    const current = currentWeekStreak(goal, entries, today)
    const monday = weekStart(today)
    stats.currentStreak = current
    stats.longestStreak = Math.max(current, longestWeekRun(goal, entries))
    stats.thisWeekCount = entries.filter((e) => e.kind === 'session' && e.day >= monday).length
    if (active) stats.nextMilestone = nextThreshold(WEEK_MILESTONES, current, (t) => `weeks_${t}`)
  }

  if (goal.type === 'amount') {
    const target = goal.targetValue ?? 0
    const total = sumGrosze(entries)
    stats.total = total / 100
    stats.percent = target > 0 ? Math.floor((total * 100) / toGrosze(target)) : 0
    if (active) {
      const percentStep = nextThreshold(
        AMOUNT_MILESTONES_PERCENT,
        stats.percent,
        (t) => `amount_${t}`
      )
      if (percentStep)
        stats.nextMilestone = { key: percentStep.key, at: (target * percentStep.at) / 100 }
      else if (stats.percent < 100) stats.nextMilestone = { key: 'completed', at: target }
    }
  }

  const reached = goal.type === 'amount' && (stats.percent ?? 0) >= 100
  stats.deadlinePassed =
    active && goal.targetDate !== null && dateToDay(goal.targetDate) < today && !reached

  return stats
}

/** Długość ciągu kolejnych dni "done" idącego od `from` w kierunku `step` (bez `from`, gdy pusty) */
function doneRunFrom(doneDays: Set<Day>, from: Day, step: 1 | -1): number {
  let length = 0
  for (let day = from; doneDays.has(day); day = addDays(day, step)) length++
  return length
}

/**
 * Kamienie milowe, które wpadają po dodaniu wpisu `added` do `before` (ADR-019).
 * Seria dzienna liczy tylko ciągłe, potwierdzone dni: luka do uzupełnienia nie łączy ciągów.
 * Deduplikacja "raz na cel" (kwota, tygodnie) jest w serwisie, po istniejących postach.
 */
export function newMilestones(
  goal: StatsGoal,
  before: StatsEntry[],
  added: StatsEntry,
  today: Day
): MilestoneKey[] {
  if (goal.type === 'daily_streak') {
    if (added.kind !== 'done') return []
    const doneDays = new Set(before.filter((e) => e.kind === 'done').map((e) => e.day))
    const left = doneRunFrom(doneDays, addDays(added.day, -1), -1)
    const right = doneRunFrom(doneDays, addDays(added.day, 1), 1)
    const previous = Math.max(left, right)
    const joined = left + 1 + right
    return STREAK_MILESTONES.filter((t) => previous < t && t <= joined).map(
      (t): MilestoneKey => `streak_${t}`
    )
  }

  if (goal.type === 'amount') {
    if (added.kind !== 'deposit') return []
    const target = toGrosze(goal.targetValue ?? 0)
    const s0 = sumGrosze(before)
    const s1 = s0 + toGrosze(added.value)
    const keys: MilestoneKey[] = AMOUNT_MILESTONES_PERCENT.filter(
      (p) => s0 * 100 < p * target && p * target <= s1 * 100
    ).map((p): MilestoneKey => `amount_${p}`)
    if (s0 < target && target <= s1) keys.push('completed')
    return keys
  }

  if (added.kind !== 'session') return []
  const w0 = currentWeekStreak(goal, before, today)
  const w1 = currentWeekStreak(goal, [...before, added], today)
  return WEEK_MILESTONES.filter((t) => w0 < t && t <= w1).map((t): MilestoneKey => `weeks_${t}`)
}

/** Pierwszy i ostatni dzień ciągu kolejnych dni "done", który zawiera `day` (wpisy już z nim) */
export function doneRunBounds(entries: StatsEntry[], day: Day): { start: Day; end: Day } {
  const doneDays = new Set(entries.filter((e) => e.kind === 'done').map((e) => e.day))
  let start = day
  while (doneDays.has(addDays(start, -1))) start = addDays(start, -1)
  let end = day
  while (doneDays.has(addDays(end, 1))) end = addDays(end, 1)
  return { start, end }
}

/**
 * Czy próg jest nadal osiągnięty przy podanych wpisach. Służy przy usuwaniu wpisu: post progu,
 * który nadal jest prawdziwy, przepinamy na inny wpis zamiast usuwać go kaskadowo.
 * Seria dzienna: false (próg należy do ciągu, który usunięcie przerywa).
 */
export function milestoneStillReached(
  goal: StatsGoal,
  entries: StatsEntry[],
  key: MilestoneKey
): boolean {
  const target = toGrosze(goal.targetValue ?? 0)
  if (key === 'completed') return sumGrosze(entries) >= target
  const [kind, raw] = key.split('_')
  const threshold = Number(raw)
  if (kind === 'amount') return sumGrosze(entries) * 100 >= threshold * target
  if (kind === 'weeks') return longestWeekRun(goal, entries) >= threshold
  return false
}
