import { addDays, dayToDate, parseDay, todayInAppZone } from '../domain/days.js'
import { GOAL_AMOUNT_MAX, type GoalType } from '../domain/goalRules.js'
import { roundToGrosze } from '../domain/goalStats.js'
import {
  BACKFILL_DAYS,
  KINDS_BY_GOAL_TYPE,
  NOTE_MAX_LENGTH,
  type EntryKind,
} from '../domain/progressRules.js'
import { HttpError } from './httpError.js'

export interface AddProgressInput {
  kind: EntryKind
  /** Kwota w zł dla wpłaty, 1 dla pozostałych rodzajów */
  value: number
  /** Dzień wpisu jako północ UTC */
  day: Date
  note: string | null
  shareNote: boolean
}

/**
 * Sprawdza wpis postępu z body (US03, ADR-009, ADR-019). Zbiera wszystkie błędy naraz i rzuca 400.
 * Reguły zależne od bazy (dzień już zapisany, cel nieaktywny) sprawdza serwis.
 */
export function parseProgressInput(
  body: unknown,
  goal: { type: GoalType; createdAt: Date },
  now: Date = new Date()
): AddProgressInput {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const fields: Record<string, string> = {}
  const allowedKinds = KINDS_BY_GOAL_TYPE[goal.type]

  const kind = (data.kind ?? allowedKinds[0]) as EntryKind
  if (!allowedKinds.includes(kind)) fields.kind = 'Wybierz rodzaj wpisu'

  let value = 1
  if (kind === 'deposit' && !fields.kind) {
    const amount = data.amount
    if (typeof amount !== 'number' || !Number.isFinite(amount) || roundToGrosze(amount) <= 0) {
      fields.amount = 'Podaj kwotę większą od 0 zł'
    } else if (amount > GOAL_AMOUNT_MAX) {
      fields.amount = 'Kwota może wynosić najwyżej 10 000 000 zł'
    } else {
      value = roundToGrosze(amount)
    }
  }

  const today = todayInAppZone(now)
  let day = dayToDate(today)
  if (data.day !== undefined && data.day !== null && data.day !== '') {
    const parsed = typeof data.day === 'string' ? parseDay(data.day) : null
    const text = data.day as string
    if (!parsed) fields.day = 'Podaj poprawną datę'
    else if (text > today) fields.day = 'Nie można zapisać postępu na przyszły dzień'
    else if (text < addDays(today, -BACKFILL_DAYS)) {
      fields.day = 'Ten dzień jest już za daleko, żeby go uzupełnić'
    } else if (text < todayInAppZone(goal.createdAt)) {
      fields.day = 'Cel nie istniał jeszcze tego dnia'
    } else day = parsed
  }

  let note: string | null = null
  if (typeof data.note === 'string') {
    note = data.note.trim() || null
    if (note && note.length > NOTE_MAX_LENGTH) {
      fields.note = `Notatka może mieć najwyżej ${NOTE_MAX_LENGTH} znaków`
    }
  } else if (data.note !== undefined && data.note !== null) {
    fields.note = 'Notatka musi być tekstem'
  }

  let shareNote = false
  if (typeof data.shareNote === 'boolean') shareNote = data.shareNote
  else if (data.shareNote !== undefined) fields.shareNote = 'Wybierz, czy pokazać notatkę kibicom'

  if (Object.keys(fields).length > 0) {
    throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  }

  return { kind, value, day, note, shareNote }
}
