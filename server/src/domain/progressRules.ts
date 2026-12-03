// Reguły postępu (US03, ADR-019). Jedno źródło wartości po stronie serwera; te same reguły opisuje
// docs/api/progress.md dla klienta.
import type { GoalType } from './goalRules.js'

/** Rodzaje wpisu: zaliczony dzień, potknięcie, wpłata, trening */
export const ENTRY_KINDS = ['done', 'slip', 'deposit', 'session'] as const
export type EntryKind = (typeof ENTRY_KINDS)[number]

/** Jakie wpisy pasują do typu celu; pierwszy jest domyślny */
export const KINDS_BY_GOAL_TYPE: Record<GoalType, readonly EntryKind[]> = {
  daily_streak: ['done', 'slip'],
  amount: ['deposit'],
  weekly_count: ['session'],
}

/** Ile dni wstecz można uzupełnić zapomniany wpis */
export const BACKFILL_DAYS = 2
export const NOTE_MAX_LENGTH = 500

/** Progi kamieni milowych: dni serii, procent kwoty (100% = ukończenie), tygodnie z rzędu */
export const STREAK_MILESTONES = [7, 21, 30, 60, 100] as const
export const AMOUNT_MILESTONES_PERCENT = [25, 50, 75] as const
export const WEEK_MILESTONES = [4, 12] as const

export type MilestoneKey = `streak_${number}` | `amount_${number}` | `weeks_${number}` | 'completed'

/** Wpisy na jednej stronie historii celu */
export const HISTORY_PAGE_SIZE = 30
