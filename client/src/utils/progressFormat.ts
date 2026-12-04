import type { Goal, MilestoneKey } from '../api/goals'
import type { ProgressEntry } from '../api/progress'

export const APP_TIME_ZONE = 'Europe/Warsaw'

/** Zwraca dzisiejszy dzień YYYY-MM-DD w strefie czasowej aplikacji (Europe/Warsaw). */
export function getTodayDay(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: APP_TIME_ZONE }).format(now)
}

/** Parsuje YYYY-MM-DD na północ UTC. */
function dayToUtcDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** Formatuje północ UTC jako YYYY-MM-DD. */
function utcDateToDay(date: Date): string {
  const y = date.getUTCFullYear()
  const m = String(date.getUTCMonth() + 1).padStart(2, '0')
  const d = String(date.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Przesuwa dzień YYYY-MM-DD o delta dni (bez błędów zmiany czasu). */
export function addDaysToDay(day: string, delta: number): string {
  const date = dayToUtcDate(day)
  date.setUTCDate(date.getUTCDate() + delta)
  return utcDateToDay(date)
}

/** Zwraca poniedziałek tygodnia, w którym wypada `day` (poniedziałek–niedziela). */
export function getWeekStartDay(day: string): string {
  const date = dayToUtcDate(day)
  const dow = date.getUTCDay() // 0 = niedziela, 1 = poniedziałek, ...
  const diffToMonday = dow === 0 ? -6 : 1 - dow
  date.setUTCDate(date.getUTCDate() + diffToMonday)
  return utcDateToDay(date)
}

/** 7 dni bieżącego tygodnia (Pn–Nd) jako YYYY-MM-DD. */
export function getCurrentWeekDays(today: string = getTodayDay()): string[] {
  const monday = getWeekStartDay(today)
  return Array.from({ length: 7 }, (_, i) => addDaysToDay(monday, i))
}

/** „8 000 zł” (w pl-PL liczby 4-cyfrowe nie mają domyślnie separatora tysięcy). */
export function formatPln(value: number): string {
  return `${value
    .toLocaleString('en-US', {
      minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
      maximumFractionDigits: 2,
    })
    .replace(/,/g, '\u00a0')
    .replace('.', ',')} zł`
}

/** „2027-03-01T00:00:00.000Z” lub „2027-03-01” → „1 marca 2027”. */
export function formatTargetDate(isoOrDay: string): string {
  const day = isoOrDay.slice(0, 10)
  return dayToUtcDate(day).toLocaleDateString('pl-PL', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

/** Czytelna etykieta dnia względem dziś („Dziś”, „Wczoraj”, „Przedwczoraj” albo data). */
export function formatDayLabel(day: string, today: string = getTodayDay()): string {
  if (day === today) return 'Dziś'
  if (day === addDaysToDay(today, -1)) return 'Wczoraj'
  if (day === addDaysToDay(today, -2)) return 'Przedwczoraj'
  return formatTargetDate(day)
}

/** Czytelna nazwa dnia do pytania o uzupełnienie („Wczoraj” / „Przedwczoraj” / data). */
export function formatBackfillDayPrompt(day: string, today: string = getTodayDay()): string {
  if (day === addDaysToDay(today, -1)) return 'Wczoraj nie zaznaczyłeś. Było zaliczone?'
  if (day === addDaysToDay(today, -2)) return 'Przedwczoraj nie zaznaczyłeś. Było zaliczone?'
  return `Dnia ${formatTargetDate(day)} brakuje wpisu. Było zaliczone?`
}

/** Odmiana słowa „dzień” (1 dzień, 2 dni, 5 dni). */
export function pluralDays(count: number): string {
  return count === 1 ? '1 dzień' : `${count} dni`
}

/** Sama forma rzeczownika dla „dni z rzędu”. */
export function daysWord(count: number): string {
  return count === 1 ? 'dzień' : 'dni'
}

/** Sama forma rzeczownika dla „tydzień / tygodnie / tygodni”. */
export function weeksWord(count: number): string {
  if (count === 1) return 'tydzień'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'tygodnie'
  }
  return 'tygodni'
}

/** Odmiana słowa „tydzień” (1 tydzień, 2 tygodnie, 5 tygodni). */
export function pluralWeeks(count: number): string {
  return `${count} ${weeksWord(count)}`
}

/** Sama forma rzeczownika dla „wpis / wpisy / wpisów”. */
export function entriesWord(count: number): string {
  if (count === 1) return 'wpis'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'wpisy'
  }
  return 'wpisów'
}

/** Odmiana słowa „wpis” (1 wpis, 2 wpisy, 5 wpisów). */
export function pluralEntries(count: number): string {
  return `${count} ${entriesWord(count)}`
}

/** Odmiana liczby kibiców na kafelku wsparcia. */
export function supportersLabel(count: number): string {
  if (count === 1) return 'osoba Ci kibicuje'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'osoby Ci kibicują'
  }
  return 'osób Ci kibicuje'
}

/** Krótka etykieta wpisu na liście historii. */
export function formatEntrySummary(entry: ProgressEntry): string {
  switch (entry.kind) {
    case 'done':
      return 'Dzień zaliczony'
    case 'slip':
      return 'Potknięcie'
    case 'deposit':
      return `+${formatPln(entry.value)}`
    case 'session':
      return 'Zaliczone (+1)'
  }
}

/** Tytuł świętowanego kamienia milowego lub ukończenia celu. */
export function milestoneHeadline(key: MilestoneKey): string {
  if (key === 'completed') return 'Cel osiągnięty'
  const [prefix, raw] = key.split('_')
  const num = Number(raw)
  if (prefix === 'streak') return `${pluralDays(num)} z rzędu`
  if (prefix === 'amount') return `${num}% celu osiągnięte`
  if (prefix === 'weeks') return `${pluralWeeks(num)} z rzędu z celem`
  return 'Kamień milowy osiągnięty'
}

/** Opis świętowanego kamienia milowego w modalu gratulacyjnym. */
export function milestoneBody(key: MilestoneKey, goal: Goal): string {
  if (key === 'completed') {
    const target = goal.targetValue ? formatPln(goal.targetValue) : '100%'
    return `Udało Ci się osiągnąć ${target} w celu „${goal.title}”. Świetna robota.`
  }
  const [prefix, raw] = key.split('_')
  const num = Number(raw)
  if (prefix === 'streak') {
    return `Masz już ${pluralDays(num)} ciągłej serii w celu „${goal.title}”. Każdego dnia budujesz nowy nawyk.`
  }
  if (prefix === 'amount') {
    return `Przekroczyłeś ${num}% założonej kwoty w celu „${goal.title}”. Konsekwencja działa.`
  }
  if (prefix === 'weeks') {
    return `Utrzymujesz swój tygodniowy rytm już przez ${pluralWeeks(num)} w celu „${goal.title}”.`
  }
  return `Osiągnąłeś ważny etap w celu „${goal.title}”.`
}
