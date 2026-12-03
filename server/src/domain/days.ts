// Dni kalendarzowe aplikacji (US02, US03). Dzień to tekst "YYYY-MM-DD" w czasie polskim, a w bazie
// zapisujemy go jako północ UTC. Rachunki robimy na Date.UTC, więc zmiana czasu nie przesuwa dni.
import { APP_TIME_ZONE } from './goalRules.js'

/** Dzień kalendarzowy "YYYY-MM-DD" */
export type Day = string

const DAY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 24 * 60 * 60 * 1000

/** Dzień w strefie aplikacji, w którym wypada podana chwila (domyślnie teraz) */
export function todayInAppZone(now: Date = new Date()): Day {
  // Format en-CA daje akurat YYYY-MM-DD
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(now)
}

/** "YYYY-MM-DD" na północ UTC tego dnia albo null, gdy dzień nie istnieje (np. 2026-02-30) */
export function parseDay(value: string): Date | null {
  const match = DAY_PATTERN.exec(value)
  if (!match) return null
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  const sameDay =
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return sameDay ? date : null
}

/** Północ UTC danego dnia (tak zapisujemy dni w bazie) */
export function dayToDate(day: Day): Date {
  return new Date(`${day}T00:00:00.000Z`)
}

/** Dzień zapisany w bazie jako północ UTC z powrotem na "YYYY-MM-DD" */
export function dateToDay(date: Date): Day {
  return date.toISOString().slice(0, 10)
}

export function addDays(day: Day, n: number): Day {
  return dateToDay(new Date(dayToDate(day).getTime() + n * DAY_MS))
}

/** Poniedziałek tygodnia, w którym wypada dzień (tydzień pon–niedz) */
export function weekStart(day: Day): Day {
  const weekday = dayToDate(day).getUTCDay() // 0 = niedziela
  return addDays(day, -((weekday + 6) % 7))
}
