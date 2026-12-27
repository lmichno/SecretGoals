// Statystyki profilu liczone z historii wpisów (ADR-025). Czyste funkcje, jak w goalStats.ts.
import { addDays, weekStart, type Day } from './days.js'

export const ACTIVITY_WEEKS = 5

export interface ActivityDay {
  day: Day
  /** Liczba wpisów postępu ze wszystkich celów tego dnia */
  count: number
}

/** Pierwszy dzień mapy aktywności: poniedziałek sprzed 4 tygodni (razem z bieżącym 5 tygodni) */
export function activityStart(today: Day): Day {
  return addDays(weekStart(today), -7 * (ACTIVITY_WEEKS - 1))
}

/** Mapa aktywności dzień po dniu, od poniedziałku do dziś (bez dni, których jeszcze nie było) */
export function buildActivity(entryDays: Day[], today: Day): ActivityDay[] {
  const counts = new Map<Day, number>()
  for (const day of entryDays) counts.set(day, (counts.get(day) ?? 0) + 1)
  const activity: ActivityDay[] = []
  for (let day = activityStart(today); day <= today; day = addDays(day, 1)) {
    activity.push({ day, count: counts.get(day) ?? 0 })
  }
  return activity
}
