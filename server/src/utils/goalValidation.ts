import { parseDay, todayInAppZone } from '../domain/days.js'
import {
  DEFAULT_GOAL_CATEGORY,
  DEFAULT_GOAL_TYPE,
  GOAL_AMOUNT_MAX,
  GOAL_DESCRIPTION_MAX_LENGTH,
  GOAL_TARGET_DATE_MAX_YEARS,
  GOAL_TITLE_MAX_LENGTH,
  GOAL_WEEKLY_MAX,
  GOAL_WEEKLY_MIN,
  isGoalCategory,
  isGoalType,
  type GoalType,
} from '../domain/goalRules.js'
import { roundToGrosze } from '../domain/goalStats.js'
import type { CreateGoalInput } from '../services/goalsService.js'
import { HttpError } from './httpError.js'

// Funkcje dni są w domain/days.ts; eksport zostaje, bo korzystają z niego testy i inne moduły
export { todayInAppZone }

function parseTargetValue(type: GoalType, value: unknown): number | null | string {
  // Seria dzienna nie ma wartości docelowej. Starą wartość z formularza (po zmianie typu) pomijamy.
  if (type === 'daily_streak') return null

  if (type === 'amount') {
    // Próg po zaokrągleniu: 0,004 zł dałoby cel 0 zł
    if (typeof value !== 'number' || !Number.isFinite(value) || roundToGrosze(value) <= 0) {
      return 'Podaj kwotę większą od zera'
    }
    if (value > GOAL_AMOUNT_MAX) return 'Kwota może wynosić najwyżej 10 000 000 zł'
    return roundToGrosze(value)
  }

  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    value < GOAL_WEEKLY_MIN ||
    value > GOAL_WEEKLY_MAX
  ) {
    return `Podaj liczbę od ${GOAL_WEEKLY_MIN} do ${GOAL_WEEKLY_MAX}`
  }
  return value
}

/**
 * Termin celu (US02): "YYYY-MM-DD" od dziś (czas polski) do 5 lat naprzód. Pusty = brak terminu.
 * Zwraca datę (północ UTC), null albo komunikat błędu.
 */
export function parseTargetDate(value: unknown, now: Date): Date | null | string {
  if (value === undefined || value === null || value === '') return null
  const parsed = typeof value === 'string' ? parseDay(value) : null
  const today = todayInAppZone(now)
  const maxDay = `${Number(today.slice(0, 4)) + GOAL_TARGET_DATE_MAX_YEARS}${today.slice(4)}`
  if (!parsed) return 'Podaj poprawną datę'
  if ((value as string) < today) return 'Termin nie może być w przeszłości'
  if ((value as string) > maxDay) {
    return `Termin może być najpóźniej za ${GOAL_TARGET_DATE_MAX_YEARS} lat`
  }
  return parsed
}

/**
 * Sprawdza dane nowego celu z body (US02, ADR-009). Zbiera wszystkie błędy naraz i rzuca 400
 * z polami do wyświetlenia pod formularzem. Pól spoza listy (np. userId, status) nie czyta.
 */
export function parseGoalInput(body: unknown, now: Date = new Date()): CreateGoalInput {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const fields: Record<string, string> = {}

  const title = typeof data.title === 'string' ? data.title.trim() : ''
  if (!title) {
    fields.title = 'Podaj nazwę celu'
  } else if (title.length > GOAL_TITLE_MAX_LENGTH) {
    fields.title = `Nazwa może mieć najwyżej ${GOAL_TITLE_MAX_LENGTH} znaków`
  }

  let description: string | null = null
  if (typeof data.description === 'string') {
    description = data.description.trim() || null
    if (description && description.length > GOAL_DESCRIPTION_MAX_LENGTH) {
      fields.description = `Opis może mieć najwyżej ${GOAL_DESCRIPTION_MAX_LENGTH} znaków`
    }
  } else if (data.description !== undefined && data.description !== null) {
    fields.description = 'Opis musi być tekstem'
  }

  const category = data.category ?? DEFAULT_GOAL_CATEGORY
  if (!isGoalCategory(category)) fields.category = 'Wybierz kategorię z listy'

  const type = data.type ?? DEFAULT_GOAL_TYPE
  let targetValue: number | null = null
  if (!isGoalType(type)) {
    fields.type = 'Wybierz typ celu'
  } else {
    const parsed = parseTargetValue(type, data.targetValue)
    if (typeof parsed === 'string') fields.targetValue = parsed
    else targetValue = parsed
  }

  let targetDate: Date | null = null
  if (data.targetDate !== undefined) {
    const parsed = parseTargetDate(data.targetDate, now)
    if (typeof parsed === 'string') fields.targetDate = parsed
    else targetDate = parsed
  }

  let isPublic = true
  if (typeof data.isPublic === 'boolean') {
    isPublic = data.isPublic
  } else if (data.isPublic !== undefined) {
    fields.isPublic = 'Wybierz widoczność'
  }

  if (Object.keys(fields).length > 0) {
    throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  }

  return {
    title,
    description,
    category: category as CreateGoalInput['category'],
    type: type as CreateGoalInput['type'],
    targetValue,
    targetDate,
    isPublic,
  }
}

export interface UpdateGoalInput {
  targetDate?: Date | null
  status?: 'completed' | 'archived'
}

/** Decyzja po terminie (US03): nowy termin albo zakończenie / archiwizacja celu */
export function parseGoalUpdate(body: unknown, now: Date = new Date()): UpdateGoalInput {
  const data = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const fields: Record<string, string> = {}
  const input: UpdateGoalInput = {}

  if ('targetDate' in data) {
    const parsed = parseTargetDate(data.targetDate, now)
    if (typeof parsed === 'string') fields.targetDate = parsed
    else input.targetDate = parsed
  }

  if (data.status !== undefined) {
    if (data.status === 'completed' || data.status === 'archived') input.status = data.status
    else fields.status = 'Wybierz: zakończ albo zarchiwizuj'
  }

  if (!('targetDate' in data) && data.status === undefined) {
    fields.status = 'Wybierz, co zrobić z celem'
  }

  if (Object.keys(fields).length > 0) {
    throw new HttpError(400, 'Popraw zaznaczone pola', fields)
  }
  return input
}
